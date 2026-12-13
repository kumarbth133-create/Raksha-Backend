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
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ DB Error:", err));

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
  console.log(`📡 http://localhost:${PORT}`);
});
