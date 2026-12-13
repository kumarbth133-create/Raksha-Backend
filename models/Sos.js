const mongoose = require("mongoose");

const sosSchema = new mongoose.Schema(
  {
    latitude: {
      type: Number,
      required: [true, "Latitude is required"],
    },
    longitude: {
      type: Number,
      required: [true, "Longitude is required"],
    },
    locationLink: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    smsSentTo: [String],   // list of phone numbers SMS was sent to
    whatsappSentTo: [String],
    emailSentTo: [String], // list of emails email was sent to
    callMadeTo: [String],  // list of phone numbers called
    status: {
      type: String,
      enum: ["success", "partial", "failed"],
      default: "success",
    },
    errorLog: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Sos", sosSchema);
