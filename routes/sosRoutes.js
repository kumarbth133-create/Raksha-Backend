const express = require("express");
const router = express.Router();
const twilio = require("twilio");
const nodemailer = require("nodemailer");

const Sos = require("../models/Sos");
const Contact = require("../models/Contact");

// ─── Twilio Client ────────────────────────────────────────────────────────────
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// ─── Nodemailer Transporter ───────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS, // Use Gmail App Password (not your real password)
  },
});

// ─── Helper: Send SMS ─────────────────────────────────────────────────────────
async function sendSMS(to, message) {
  return twilioClient.messages.create({
    body: message,
    from: process.env.TWILIO_PHONE,
    to: to,
  });
}

// ─── Helper: Make Call ────────────────────────────────────────────────────────
async function makeCall(to) {
  return twilioClient.calls.create({
    twiml: `<Response>
      <Say voice="alice">
        Emergency Alert! Someone needs your help urgently.
        Please check your SMS messages immediately for their live location.
        This is an automated call from Raksha AI Emergency App.
      </Say>
    </Response>`,
    from: process.env.TWILIO_PHONE,
    to: to,
  });
}

// ─── Helper: Send Email ───────────────────────────────────────────────────────
async function sendEmail(to, locationLink, timestamp) {
  const mailOptions = {
    from: `"Raksha AI 🚨" <${process.env.EMAIL_USER}>`,
    to: to,
    subject: "🚨 SOS ALERT - Emergency! Someone Needs Help Now!",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 2px solid #e74c3c; border-radius: 10px; overflow: hidden;">
        <div style="background: #e74c3c; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0;">🚨 SOS EMERGENCY ALERT</h1>
          <p style="margin: 5px 0; font-size: 16px;">Raksha AI - Emergency Safety App</p>
        </div>
        <div style="padding: 30px; background: #fff8f8;">
          <h2 style="color: #e74c3c;">⚠️ Someone Needs Immediate Help!</h2>
          <p style="font-size: 16px; color: #333;">
            An SOS alert has been triggered. Please respond immediately.
          </p>
          <div style="background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <p><strong>📅 Time:</strong> ${new Date(timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            <p><strong>📍 Location:</strong></p>
            <a href="${locationLink}" 
               style="display: inline-block; background: #e74c3c; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 16px; margin-top: 8px;">
              🗺️ View Live Location on Google Maps
            </a>
          </div>
          <p style="color: #666; font-size: 14px; margin-top: 20px;">
            ⚡ Please act immediately and contact the person or emergency services.
          </p>
        </div>
        <div style="background: #333; color: #aaa; padding: 15px; text-align: center; font-size: 13px;">
          This is an automated alert from <strong>Raksha AI</strong> - Emergency Safety App
        </div>
      </div>
    `,
  };
  return transporter.sendMail(mailOptions);
}

// ─── POST /api/send-sos ───────────────────────────────────────────────────────
router.post("/send-sos", async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    // Validate coordinates
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: "Latitude and longitude are required",
      });
    }

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lng)) {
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

    const smsNumbers = contacts.map((c) => c.phone).filter(Boolean);
    const emailAddresses = contacts.map((c) => c.email).filter(Boolean);

    const smsSentTo = [];
    const emailSentTo = [];
    const callMadeTo = [];
    const errors = [];

    // ── Send SMS to all contacts ────────────────────────────────────────────
    const smsMessage = `🚨 SOS ALERT!\nSomeone needs your help urgently.\n📍 Live Location: ${locationLink}\n⏰ Time: ${timestamp.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}\n- Raksha AI Emergency App`;

    for (const phone of smsNumbers) {
      try {
        await sendSMS(phone, smsMessage);
        smsSentTo.push(phone);
        console.log(`✅ SMS sent to ${phone}`);
      } catch (err) {
        errors.push(`SMS to ${phone}: ${err.message}`);
        console.error(`❌ SMS failed to ${phone}:`, err.message);
      }
    }

    // ── Make calls to all contacts ─────────────────────────────────────────
    for (const phone of smsNumbers) {
      try {
        await makeCall(phone);
        callMadeTo.push(phone);
        console.log(`✅ Call made to ${phone}`);
      } catch (err) {
        errors.push(`Call to ${phone}: ${err.message}`);
        console.error(`❌ Call failed to ${phone}:`, err.message);
      }
    }

    // ── Send emails to all contacts ────────────────────────────────────────
    for (const email of emailAddresses) {
      try {
        await sendEmail(email, locationLink, timestamp);
        emailSentTo.push(email);
        console.log(`✅ Email sent to ${email}`);
      } catch (err) {
        errors.push(`Email to ${email}: ${err.message}`);
        console.error(`❌ Email failed to ${email}:`, err.message);
      }
    }

    // Determine overall status
    const totalAttempts = smsNumbers.length + emailAddresses.length;
    const totalSuccess = smsSentTo.length + emailSentTo.length;
    let status = "success";
    if (totalSuccess === 0 && totalAttempts > 0) status = "failed";
    else if (errors.length > 0) status = "partial";

    // ── Save SOS log to MongoDB ────────────────────────────────────────────
    const sosLog = new Sos({
      latitude: lat,
      longitude: lng,
      locationLink,
      timestamp,
      smsSentTo,
      emailSentTo,
      callMadeTo,
      status,
      errorLog: errors.join(" | "),
    });
    await sosLog.save();
    console.log("💾 SOS log saved to MongoDB");

    res.json({
      success: true,
      message: "SOS triggered successfully",
      details: {
        locationLink,
        timestamp,
        smsSentTo,
        emailSentTo,
        callMadeTo,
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
