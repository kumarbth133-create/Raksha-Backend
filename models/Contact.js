const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Contact name is required"],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
      validate: {
        validator: function (v) {
          // Accept formats: +91XXXXXXXXXX, 91XXXXXXXXXX, 10-digit
          return /^(\+?\d{1,3})?\d{10}$/.test(v.replace(/\s|-/g, ""));
        },
        message: (props) => `${props.value} is not a valid phone number`,
      },
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      validate: {
        validator: function (v) {
          if (!v) return true; // email is optional
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: (props) => `${props.value} is not a valid email`,
      },
    },
    whatsappOptIn: {
      type: Boolean,
      default: false,
    },
    relationship: {
      type: String,
      trim: true,
      default: "Emergency Contact",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Contact", contactSchema);
