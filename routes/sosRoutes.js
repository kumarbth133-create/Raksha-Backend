const express = require("express");
const router = express.Router();
const twilio = require("twilio");

const Sos = require("../models/Sos");
const Contact = require("../models/Contact");

// ─── Twilio Client ────────────────────────────────────────────────────────────
let twilioClient;

function getTwilioClient() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!accountSid || !authToken) {
    throw new Error("Twilio is not configured. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.");
  }

  if (!twilioClient) {
    twilioClient = twilio(accountSid, authToken);
  }

  return twilioClient;
}

function getWhatsAppSender() {
  const sender = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (!sender || !/^whatsapp:\+[1-9]\d{7,14}$/.test(sender)) {
    throw new Error("TWILIO_WHATSAPP_FROM must be a WhatsApp-enabled Twilio sender in whatsapp:+E.164 format.");
  }
  return sender;
}

function normalizePhoneNumber(phone) {
  const value = String(phone).trim().replace(/[\s().-]/g, "");

  if (/^\+[1-9]\d{7,14}$/.test(value)) {
    return value;
  }

  const digits = value.replace(/^\+/, "");
  if (/^\d{10}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (/^[1-9]\d{10,14}$/.test(digits)) {
    return `+${digits}`;
  }

  throw new Error("Use a valid phone number with country code (for example, +91...).");
}

// ─── Helper: Send WhatsApp SOS ────────────────────────────────────────────────
async function sendWhatsApp(to, message, locationLink, timestamp) {
  const contentSid = process.env.TWILIO_WHATSAPP_CONTENT_SID?.trim();
  const options = {
    from: getWhatsAppSender(),
    to: `whatsapp:${to}`,
  };

  if (contentSid) {
    options.contentSid = contentSid;
    options.contentVariables = JSON.stringify({
      "1": locationLink,
      "2": timestamp.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    });
  } else {
    options.body = message;
  }

  return getTwilioClient().messages.create(options);
}

// ─── POST /api/send-sos ───────────────────────────────────────────────────────
router.post("/send-sos", async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    // Validate coordinates
    if (latitude === undefined || latitude === null || longitude === undefined || longitude === null) {
      return res.status(400).json({
        success: false,
        message: "Latitude and longitude are required",
      });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        success: false,
        message: "Invalid latitude or longitude values",
      });
    }

    // Build location link
    const locationLink = `https://www.google.com/maps?q=${lat},${lng}`;
    const timestamp = new Date();

    console.log(`📍 SOS Received → Lat: ${lat}, Lng: ${lng}`);
    console.log(`🔗 Location: ${locationLink}`);

    // Fetch all emergency contacts from DB
    const contacts = await Contact.find();

    if (contacts.length === 0) {
      console.log("⚠️  No emergency contacts found in database");
    }

    const errors = [];
    const whatsappNumbers = [];
    for (const contact of contacts) {
      if (contact.whatsappOptIn !== true) {
        continue;
      }

      try {
        const phone = normalizePhoneNumber(contact.phone);
        whatsappNumbers.push(phone);
      } catch (err) {
        errors.push(`${contact.name}: ${err.message}`);
      }
    }

    const whatsappSentTo = [];
    const whatsappSkipped = contacts.filter((contact) => contact.whatsappOptIn !== true).length;

    if (contacts.length === 0) {
      errors.push("No emergency contacts are saved.");
    } else if (whatsappNumbers.length === 0 && whatsappSkipped === contacts.length) {
      errors.push("No contacts have opted in to WhatsApp SOS alerts.");
    }

    const whatsappMessage = `🚨 SOS ALERT! Someone needs your help urgently.\n📍 Current location at SOS time: ${locationLink}\n⏰ Time: ${timestamp.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}\n- Raksha AI Support`;

    for (const phone of whatsappNumbers) {
      try {
        await sendWhatsApp(phone, whatsappMessage, locationLink, timestamp);
        whatsappSentTo.push(phone);
        console.log(`✅ WhatsApp alert accepted for ${phone}`);
      } catch (err) {
        errors.push(`WhatsApp to ${phone}: ${err.message}`);
        console.error(`❌ WhatsApp failed to ${phone}:`, err.message);
      }
    }

    const status = whatsappSentTo.length === 0 ? "failed" : errors.length > 0 ? "partial" : "success";

    // ── Save SOS log to MongoDB ────────────────────────────────────────────
    const sosLog = new Sos({
      latitude: lat,
      longitude: lng,
      locationLink,
      timestamp,
      whatsappSentTo,
      status,
      errorLog: errors.join(" | "),
    });
    await sosLog.save();
    console.log("💾 SOS log saved to MongoDB");

    res.status(whatsappSentTo.length > 0 ? 200 : 502).json({
      success: whatsappSentTo.length > 0,
      message: whatsappSentTo.length > 0 ? "WhatsApp SOS accepted by Twilio" : "WhatsApp SOS could not be queued",
      details: {
        locationLink,
        timestamp,
        whatsappSentTo,
        whatsappSkipped,
        status,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error) {
    console.error("❌ SOS error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /api/sos-history ─────────────────────────────────────────────────────
router.get("/sos-history", async (req, res) => {
  try {
    const history = await Sos.find().sort({ timestamp: -1 }).limit(50);
    res.json({ success: true, count: history.length, history });
  } catch (error) {
    console.error("SOS history error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /api/update-location (live tracking) ────────────────────────────────
// Receives updated coordinates every few seconds (called from frontend)
router.post("/update-location", async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ success: false, message: "Coordinates required" });
    }

    const locationLink = `https://www.google.com/maps?q=${latitude},${longitude}`;
    console.log(`📡 Location update → ${latitude}, ${longitude}`);

    res.json({
      success: true,
      message: "Location updated",
      locationLink,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
