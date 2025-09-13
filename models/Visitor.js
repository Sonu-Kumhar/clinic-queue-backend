const mongoose = require("mongoose");

const patientSchema = new mongoose.Schema({
  name: { type: String, required: true },
  tokenNumber: { type: Number, required: true },
  status: { type: String, default: "waiting" } // waiting or done
});

module.exports = mongoose.model("Patient", patientSchema);
