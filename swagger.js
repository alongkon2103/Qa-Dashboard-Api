import swaggerAutogen from "swagger-autogen";

const doc = {
  info: {
    title: "API Project QA",
    description: "API for project QA",
    version: "1.0.0",
  },
  host: "26.196.159.160:3000", // IP ของ server บน Radmin VPN
  schemes: ["http"],
};

const outputFile = "./swagger-output.json"; // ไฟล์ที่จะสร้าง
const endpointsFiles = ["./server.js"]; // สแกน route จาก server.js

swaggerAutogen()(outputFile, endpointsFiles, doc);
