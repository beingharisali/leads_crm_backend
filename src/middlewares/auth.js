const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401);
    throw new Error("Not authenticated");
  }

  let payload;
  try {
    payload = jwt.verify(header.split(" ")[1], process.env.JWT_ACCESS_SECRET);
  } catch {
    res.status(401);
    throw new Error("Invalid or expired token");
  }

  const user = await User.findById(payload.id);
  if (!user) {
    res.status(401);
    throw new Error("User no longer exists");
  }

  req.user = user;
  next();
};
// Blocks users who signed up but haven't been approved by an admin yet
const requireApproved = (req, res, next) => {
  if (req.user.isApproved === false) {
    res.status(403);
    throw new Error("Your account is waiting for admin approval");
  }
  next();
};

module.exports = { protect, requireApproved };