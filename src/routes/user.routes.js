const router = require("express").Router();
const {
  getUsers,
  createUser,
  updateUserRole,
  deleteUser,
  approveUser,
} = require("../controllers/user.controller");
const { protect } = require("../middlewares/auth");
const { authorize } = require("../middlewares/role");

router.use(protect, authorize("admin"));

router.get("/", getUsers);
router.post("/", createUser);
router.patch("/:id/role", updateUserRole);
router.delete("/:id", deleteUser);
router.patch("/:id/approve", approveUser);

module.exports = router;