const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const contactRoutes = require("./routes/contactRoutes");
const sosRoutes = require("./routes/sosRoutes");

const app = express();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── MongoDB Connection ───────────────────────────────────────────────────────
let mongoConnection;

async function connectToMongo() {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI is not configured.");
  }

  if (!mongoConnection) {
    mongoConnection = mongoose
      .connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
      .then(() => {
        console.log("✅ MongoDB Connected");
      })
      .catch((error) => {
        mongoConnection = null;
        throw error;
      });
  }

  await mongoConnection;
}

app.use(async (req, res, next) => {
  try {
    await connectToMongo();
    next();
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error.message);
    res.status(503).json({
      success: false,
      message: process.env.MONGO_URI
        ? "MongoDB unavailable. Check the Backend Vercel MONGO_URI and MongoDB Atlas Network Access."
        : "MONGO_URI is missing from the Backend Vercel Environment Variables.",
    });
  }
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/api", contactRoutes);
app.use("/api", sosRoutes);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    status: "running",
    message: "🚀 Raksha AI Backend Running...",
    endpoints: {
      addContact: "POST /api/add-contact",
      getContacts: "GET /api/contacts",
      deleteContact: "DELETE /api/contacts/:id",
      sendSOS: "POST /api/send-sos",
      sosHistory: "GET /api/sos-history",
    },
  });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("❌ Server Error:", err.stack);
  res.status(500).json({ success: false, error: "Internal server error" });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log("📡 Backend listener ready");
});
