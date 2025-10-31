import express from "express";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { io } from "../server.js";
const router = express.Router();
const prisma = new PrismaClient();

// ดึงข้อมูล Task ทั้งหมด
router.get("/", async (req, res) => {
  try {
    const tasks = await prisma.task.findMany({
      include: { images: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(tasks);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "ไม่สามารถดึงข้อมูล Task ได้" });
  }
});

// ดึง Task ตาม id
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const task = await prisma.task.findUnique({
      where: { id }, // ถ้า id เป็น Int ให้ใช้ parseInt(id)
      include: { images: true },
    });

    if (!task) return res.status(404).json({ error: "ไม่พบ Task ที่ระบุ" });

    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูล Task" });
  }
});

router.post("/", async (req, res) => {
  console.log("Body received:", req.body);

  const { name, status, state } = req.body;

  if (!name) return res.status(400).json({ error: "กรุณาส่ง name" });

  try {
    const newTask = await prisma.task.create({
      data: { name, status: status || "Start", state: state || "Past" },
    });

    const folderPath = path.join("uploads", "task", newTask.id);

    if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });

    res.status(201).json({
      message: "สร้าง Task และโฟลเดอร์สำเร็จ",
      task: newTask,
      folder: folderPath,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการสร้าง Task" });
  }
});


router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let { count, name, state, status, image, good_count, bad_count, goal } = req.body || {};
    console.log(req.body)
    if (!id) return res.status(400).json({ error: "กรุณาระบุ id" });
    // ✅ ตรวจสอบก่อนใช้ toLowerCase()
    if (typeof state === "string" && state.toLowerCase() === "past") {
      status = "Stop";
    }

    const updatedTask = await prisma.task.update({
      where: { id: String(id) },
      data: {
        ...(count !== undefined && { count }),
        ...(name !== undefined && { name }),
        ...(state !== undefined && { state }),
        ...(status !== undefined && { status }),
        ...(good_count !== undefined && { good_count }),
        ...(bad_count !== undefined && { bad_count }),
        ...(goal !== undefined && { goal }),
        ...(image !== undefined && { image }),
      },
    });


    // ดึง task ใหม่พร้อม images
    const taskWithImages = await prisma.task.findUnique({
      where: { id: String(id) },
      include: { images: true },
    });

    // ส่ง event ให้ client
    io.emit("taskUpdated", taskWithImages);
    io.to(taskWithImages.id).emit("taskUpdated", taskWithImages);

    res.json({ message: "อัปเดต Task สำเร็จ", task: taskWithImages });

  } catch (err) {
    console.error("Error updating task:", err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการอัปเดต Task" });
  }
});



router.get("/status/:status", async (req, res) => {
  try {
    const { status } = req.params;

    const tasks = await prisma.task.findMany({
      where: {
        status: {
          equals: status,
          mode: "insensitive",
        },
      },
    });

    res.json({
      tasks
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึง Task" });
  }
});

router.get("/state/:state", async (req, res) => {
  try {
    const { state } = req.params;
    const tasks = await prisma.task.findMany({
      where: {
        state: {
          equals: state,
          mode: "insensitive",
        },
      },
    });

    res.json({
      tasks
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึง Task" });
  }
});




// ลบ Task และรูปภาพ
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.image.deleteMany({ where: { taskId: id } });
    await prisma.task.delete({ where: { id } });

    res.json({ message: "ลบ Task และรูปภาพที่เกี่ยวข้องสำเร็จ" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการลบ Task" });
  }
});

// ✅ แก้ไขตรงนี้: ใช้ export default แทน module.exports
export default router;
