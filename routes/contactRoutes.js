const express = require("express");
const router = express.Router();
const Contact = require("../models/Contact");

// ─── POST /api/add-contact ────────────────────────────────────────────────────
// Add a new emergency contact
router.post("/add-contact", async (req, res) => {
  try {
    const { name, phone, email, relationship, whatsappOptIn } = req.body;

    // Basic required-field check
    if (!name || !phone) {
      return res
        .status(400)
        .json({ success: false, message: "Name and phone are required" });
    }

    const contact = new Contact({
      name,
      phone,
      email,
      relationship,
      whatsappOptIn: whatsappOptIn === true,
    });
    await contact.save();

    res.status(201).json({
      success: true,
      message: "Emergency contact added successfully",
      contact,
    });
  } catch (error) {
    // Mongoose validation errors
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(", ") });
    }
    console.error("Add contact error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /api/contacts ────────────────────────────────────────────────────────
// Get all emergency contacts
router.get("/contacts", async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 });
    res.json({ success: true, count: contacts.length, contacts });
  } catch (error) {
    console.error("Get contacts error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.patch("/contacts/:id/whatsapp-opt-in", async (req, res) => {
  const { whatsappOptIn } = req.body;
  if (typeof whatsappOptIn !== "boolean") {
    return res.status(400).json({ success: false, message: "whatsappOptIn must be a boolean" });
  }

  try {
    const contact = await Contact.findByIdAndUpdate(
      req.params.id,
      { whatsappOptIn },
      { new: true, runValidators: true }
    );
    if (!contact) {
      return res.status(404).json({ success: false, message: "Contact not found" });
    }
    res.json({ success: true, contact });
  } catch (error) {
    console.error("Update WhatsApp opt-in error:", error);
    res.status(error.name === "CastError" ? 400 : 500).json({
      success: false,
      message: error.message,
    });
  }
});

// ─── DELETE /api/contacts/:id ─────────────────────────────────────────────────
// Delete an emergency contact by ID
router.delete("/contacts/:id", async (req, res) => {
  try {
    const contact = await Contact.findByIdAndDelete(req.params.id);
    if (!contact) {
      return res.status(404).json({ success: false, message: "Contact not found" });
    }
    res.json({ success: true, message: "Contact deleted successfully" });
  } catch (error) {
    console.error("Delete contact error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
