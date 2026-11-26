const User = require("../models/User");

const ROLES = ["admin", "user"];

const getUsers = async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users });
};

const createUser = async (req, res) => {
  const { name, email, password, role = "user" } = req.body;

  if (![name, email, password].every((v) => typeof v === "string" && v.trim())) {
    res.status(400);
    throw new Error("Name, email and password are required");
  }
  if (password.length < 8) {
    res.status(400);
    throw new Error("Password must be at least 8 characters");
  }
  if (!ROLES.includes(role)) {
    res.status(400);
    throw new Error(`Role must be one of: ${ROLES.join(", ")}`);
  }
  if (await User.findOne({ email: email.toLowerCase().trim() })) {
    res.status(409);
    throw new Error("A user with this email already exists");
  }

  const user = await User.create({ name, email, password, role });
  res.status(201).json({
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
};

const updateUserRole = async (req, res) => {
  const { role } = req.body;

  if (!ROLES.includes(role)) {
    res.status(400);
    throw new Error(`Role must be one of: ${ROLES.join(", ")}`);
  }
  if (req.params.id === req.user.id) {
    res.status(400);
    throw new Error("You cannot change your own role");
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role },
    { new: true, runValidators: true }
  );
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  res.json({ user });
};

const deleteUser = async (req, res) => {
  if (req.params.id === req.user.id) {
    res.status(400);
    throw new Error("You cannot delete your own account");
  }

  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  res.json({ message: "User deleted" });
};
const approveUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isApproved: true },
    { new: true }
  );
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  res.json({ user });
};

module.exports = { getUsers, createUser, updateUserRole, deleteUser, approveUser };