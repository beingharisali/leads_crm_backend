const router = require("express").Router();
const {
  createActivity,
  getLeadActivities,
  deleteActivity,
} = require("../controllers/activity.controller");
const { protect, requireApproved } = require("../middlewares/auth");

router.use(protect, requireApproved);

router.post("/", createActivity);
router.get("/lead/:leadId", getLeadActivities);
router.delete("/:id", deleteActivity);

module.exports = router;