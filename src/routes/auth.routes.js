const router = require("express").Router();
const { register, login, refresh, logout, me } = require("../controllers/auth.controller");
const { protect } = require("../middlewares/auth");
const { authLimiter } = require("../middlewares/rateLimiter");

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", protect, me);

module.exports = router;