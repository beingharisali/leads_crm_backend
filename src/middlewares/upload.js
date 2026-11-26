const multer = require("multer");
const path = require("path");

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== ".csv") {
      const err = new Error("Only .csv files are allowed");
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

module.exports = upload;