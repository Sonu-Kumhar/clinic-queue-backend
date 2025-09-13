require("dotenv").config(); // load .env variables
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const Patient = require("./models/Visitor");
const Queue = require("./models/Queue");

const app = express();
app.use(express.json());

// CORS setup (update origin after frontend deploy)
app.use(cors({
  origin: "*",
  methods: ["GET", "POST"],
  credentials: true
}));

// Setup server with Socket.IO
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// MongoDB connection (from .env)
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// Ensure queue document exists
const initQueue = async () => {
  let q = await Queue.findOne();
  if (!q) {
    await Queue.create({ currentNumber: 0 });
  }
};
initQueue();

// 🔹 API Routes

// Register new patient
app.post("/api/register", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: "Name required" });

    const patients = await Patient.find().sort({ tokenNumber: -1 }).limit(1);
    const lastToken = patients.length > 0 ? patients[0].tokenNumber : 0;
    const newToken = lastToken + 1;

    const patient = await Patient.create({ name, tokenNumber: newToken });

    io.emit("queueUpdate");
    res.json(patient);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get current queue status
app.get("/api/status", async (req, res) => {
  const queue = await Queue.findOne();
  const patients = await Patient.find({ status: "waiting" }).sort({ tokenNumber: 1 });
  res.json({ currentNumber: queue.currentNumber, patients });
});

// Admin marks current patient done
app.post("/api/admin/done", async (req, res) => {
  try {
    const queue = await Queue.findOne();

    // Prevent increment if no patients
    const nextPatient = await Patient.findOne({ tokenNumber: queue.currentNumber + 1, status: "waiting" });
    if (!nextPatient) {
      return res.status(400).json({ error: "No patients in waiting list" });
    }

    queue.currentNumber += 1;
    await queue.save();

    await Patient.updateOne(
      { tokenNumber: queue.currentNumber },
      { status: "done" }
    );

    io.emit("queueUpdate");
    res.json({ currentNumber: queue.currentNumber });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin reset queue
app.post("/api/admin/reset", async (req, res) => {
  try {
    await Patient.deleteMany({});
    let queue = await Queue.findOne();
    if (!queue) {
      queue = new Queue({ currentNumber: 0 });
    } else {
      queue.currentNumber = 0;
    }
    await queue.save();

    io.emit("queueUpdate");
    res.json({ success: true, currentNumber: 0, patients: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin login (hardcoded)
app.post("/api/admin/login", (req, res) => {
  const { email, password } = req.body;
  if (email === "admin@clinic.com" && password === "admin123") {
    res.json({ success: true });
  } else {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

// Socket.IO events
io.on("connection", (socket) => {
  console.log("User connected", socket.id);
  socket.on("disconnect", () => console.log("User disconnected", socket.id));
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
