import express from "express";
import { PrismaClient } from "@prisma/client";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const router = express.Router();
const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Upload folder
const uploadFolder = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadFolder)) fs.mkdirSync(uploadFolder, { recursive: true });

// Multer setup
const storage = multer.memoryStorage();
const upload = multer({ storage });

// ------------------ ROUTES ------------------

// ดึงรูปทั้งหมด
router.get("/", async (req, res) => {
  try {
    const images = await prisma.image.findMany({
      include: { task: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(images);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูล" });
  }
});

// ดึงรูปตาม id
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const image = await prisma.image.findUnique({
      where: { id },
      include: { task: true },
    });
    if (!image) return res.status(404).json({ error: "ไม่พบรูปภาพ" });
    res.json(image);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูล" });
  }
});

// อัปโหลดรูป
router.post("/", upload.single("image"), async (req, res) => {
  try {
    const { taskId, imgtype } = req.body;
    const file = req.file;

    if (!taskId) return res.status(400).json({ error: "กรุณาระบุ taskId" });
    if (!file) return res.status(400).json({ error: "กรุณาเลือกไฟล์" });

    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: "ไม่พบ Task ที่ระบุ" });

    const filename = Date.now() + "-" + file.originalname;
    const filePath = path.join(uploadFolder, "task", taskId,imgtype, filename);
    fs.writeFileSync(filePath, file.buffer);

    const newImage = await prisma.image.create({
      data: {
        name: filename,
        size: file.size.toString(),
        taskId: taskId, // directly assign taskId
        imgtype: imgtype,

        path: `uploads/task/${taskId}/${imgtype}/${filename}`,

      },
    });

    res.status(201).json({ message: "อัปโหลดรูปภาพสำเร็จ", file: newImage });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการอัปโหลด" });
  }
});
router.post("/multi", upload.array("images", 20), async (req, res) => {
  try {
    const { taskId, imgtype } = req.body;
    const files = req.files;

    if (!taskId) return res.status(400).json({ error: "กรุณาระบุ taskId" });
    if (!files || files.length === 0) return res.status(400).json({ error: "No files uploaded" });

    const taskFolder = path.join(uploadFolder, "task", taskId, imgtype);
    if (!fs.existsSync(taskFolder)) fs.mkdirSync(taskFolder, { recursive: true });

    const images = await Promise.all(
      files.map((file) => {
        const filename = Date.now() + "-" + file.originalname;
        const filePath = path.join(taskFolder, filename);
        fs.writeFileSync(filePath, file.buffer);

        return prisma.image.create({
          data: {
            name: filename,
            size: file.size.toString(),
            taskId,
            imgtype: imgtype,
            path: `uploads/task/${taskId}/${imgtype}/${filename}`,
          },
        });
      })
    );

    res.json({ message: "Upload success", images });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Upload failed" });
  }
});
// อัปเดตรูป
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, size } = req.body;

    const updatedImage = await prisma.image.update({
      where: { id },
      data: { ...(name && { name }), ...(size && { size }) },
    });

    res.json(updatedImage);
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "ไม่พบรูปภาพ" });
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการอัปเดต" });
  }
});

// ลบรูป
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const image = await prisma.image.findUnique({ where: { id } });
    if (!image) return res.status(404).json({ error: "ไม่พบรูปภาพ" });

    const filePath = path.join(uploadFolder, image.name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    const deletedImage = await prisma.image.delete({ where: { id } });
    res.json({ message: "ลบรูปภาพสำเร็จ", file: deletedImage });
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "ไม่พบรูปภาพ" });
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการลบ" });
  }
});

router.post("/delete", async (req, res) => {
  try {
    const { taskId, imageIds } = req.body;

    if (!taskId || !Array.isArray(imageIds) || imageIds.length === 0) {
      return res.status(400).json({ error: "taskId and imageIds are required" });
    }

    // ตรวจสอบ Task
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: { images: true },
    });

    if (!task) return res.status(404).json({ error: "Task not found" });

    // Folder ของ task
    const taskFolder = path.join("uploads", "task", taskId);

    if (!fs.existsSync(taskFolder)) {
      return res.status(404).json({ error: "Task folder not found" });
    }

    const deletedFiles = [];

    for (const imageId of imageIds) {
      const image = task.images.find(img => img.id === imageId);
      if (!image) continue;

      // ลบไฟล์จริง
      if (image.path) {
        const filePath = path.join(taskFolder, path.basename(image.path));
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          deletedFiles.push(filePath);
        }
      }

      // ลบจากฐานข้อมูล
      await prisma.image.delete({ where: { id: imageId } });
    }

    // ดึง Task ใหม่หลังลบ
    const updatedTask = await prisma.task.findUnique({
      where: { id: taskId },
      include: { images: true },
    });

    res.json({ message: "Images deleted successfully", deletedFiles, images: updatedTask.images });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});


export default router;
