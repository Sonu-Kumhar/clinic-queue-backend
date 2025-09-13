const mongoose = require("mongoose");

const queueSchema = new mongoose.Schema({
  currentNumber: { type: Number, default: 0 }
});

module.exports = mongoose.model("Queue", queueSchema);
