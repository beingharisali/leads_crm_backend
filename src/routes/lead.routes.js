const router = require("express").Router();
const {
  createLead,
  getLeads,
  getLead,
  updateLead,
  deleteLead,
  importLeads,
  exportLeads,
} = require("../controllers/lead.controller");
const { protect, requireApproved } = require("../middlewares/auth");
const { authorize } = require("../middlewares/role");
const upload = require("../middlewares/upload");

router.use(protect, requireApproved);

// These must come before "/:id"
router.get("/export", exportLeads);
router.post("/import", upload.single("file"), importLeads);

router.get("/", getLeads);
router.post("/", createLead);
router.get("/:id", getLead);
router.patch("/:id", updateLead);
router.delete("/:id", authorize("admin"), deleteLead);

module.exports = router;