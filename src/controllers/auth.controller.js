const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const sendEmail = require("../utils/sendEmail");

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const signAccessToken = (id) =>
  jwt.sign({ id }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });

const signRefreshToken = (id) =>
  jwt.sign({ id, jti: crypto.randomUUID() }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: "7d",
  });

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production", // switch to true-with-HTTPS when you get a domain
  sameSite: "lax",
  path: "/api/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;

const issueTokens = async (user, res) => {
  const accessToken = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id);

  await User.updateOne({ _id: user._id }, { refreshTokenHash: hashToken(refreshToken) });
  res.cookie("refreshToken", refreshToken, cookieOptions);

  return accessToken;
};

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  isApproved: u.isApproved !== false,
});

// Emails every approved admin about a new signup.
// Never blocks or fails the signup itself.
const notifyAdminsOfSignup = async (newUser) => {
  try {
    const admins = await User.find({ role: "admin", isApproved: { $ne: false } }).select(
      "name email"
    );

    const results = await Promise.allSettled(
      admins.map((admin) =>
        sendEmail({
          to: admin.email,
          subject: "New signup waiting for approval",
          text:
            `Hi ${admin.name},\n\n` +
            `${newUser.name} (${newUser.email}) just signed up for Leads CRM ` +
            `and is waiting for your approval.\n\n` +
            `Review pending users: ${process.env.CLIENT_URL}/users\n`,
        })
      )
    );

    results.forEach((r) => {
      if (r.status === "rejected") console.error("Signup email failed:", r.reason?.message);
    });
  } catch (err) {
    console.error("Signup notification failed:", err.message);
  }
};

// Only works when there are no users yet: creates the first admin
// Open signup. The very first account becomes admin, everyone after is a "user".
// Open signup. The very first account becomes an approved admin.
// Everyone after is a "user" who must be approved by an admin before using the app.
const register = async (req, res) => {
  const { name, email, password } = req.body;

  if (![name, email, password].every(isNonEmptyString)) {
    res.status(400);
    throw new Error("Name, email and password are required");
  }
  if (password.length < 8) {
    res.status(400);
    throw new Error("Password must be at least 8 characters");
  }

  const isFirstUser = (await User.countDocuments()) === 0;

  const user = await User.create({
    name,
    email,
    password,
    role: isFirstUser ? "admin" : "user",
    isApproved: isFirstUser,
  });

  const accessToken = await issueTokens(user, res);

  // Not awaited on purpose: the response must not wait for email
  if (!isFirstUser) notifyAdminsOfSignup(user);

  res.status(201).json({ accessToken, user: publicUser(user) });
};

const login = async (req, res) => {
  const { email, password } = req.body;

  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  const accessToken = await issueTokens(user, res);
  res.json({ accessToken, user: publicUser(user) });
};

const refresh = async (req, res) => {
  const token = req.cookies.refreshToken;
  if (!token) {
    res.status(401);
    throw new Error("No refresh token");
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch {
    res.status(401);
    throw new Error("Invalid or expired refresh token");
  }

  const user = await User.findById(payload.id).select("+refreshTokenHash");

  if (!user || user.refreshTokenHash !== hashToken(token)) {
    // Token was already used or revoked: invalidate everything for this user
    if (user) await User.updateOne({ _id: user._id }, { refreshTokenHash: null });
    res.status(401);
    throw new Error("Refresh token is no longer valid");
  }

  const accessToken = await issueTokens(user, res); // rotates the refresh token
  res.json({ accessToken, user: publicUser(user) });
};

const logout = async (req, res) => {
  const token = req.cookies.refreshToken;

  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
      await User.updateOne({ _id: payload.id }, { refreshTokenHash: null });
    } catch {
      // token invalid/expired: nothing to revoke
    }
  }

  res.clearCookie("refreshToken", { ...cookieOptions, maxAge: undefined });
  res.json({ message: "Logged out" });
};

const me = (req, res) => {
  res.json({ user: publicUser(req.user) });
};

module.exports = { register, login, refresh, logout, me };