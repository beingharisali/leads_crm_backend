const fs = require("fs/promises");
const Lead = require("../models/Lead");
const Activity = require("../models/Activity");
const Task = require("../models/Task");
const { parseCSV, toCSV } = require("../utils/csv");
const {
  leadAccessFilter,
  findAccessibleLead,
  assertCanAssign,
} = require("../utils/access");

const FIELDS = ["name", "email", "phone", "company", "source", "status", "assignedTo"];
const EXPORT_COLUMNS = [...FIELDS, "createdAt"];

const pick = (obj, keys) =>
  keys.reduce((acc, k) => {
    if (obj[k] !== undefined) acc[k] = obj[k];
    return acc;
  }, {});

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Combines the user's access rules with the query filters
const buildFilter = (query, user) => {
  const conditions = [];

  const access = leadAccessFilter(user);
  if (Object.keys(access).length) conditions.push(access);

  if (typeof query.status === "string" && query.status) {
    conditions.push({ status: query.status });
  }
  if (typeof query.assignedTo === "string" && query.assignedTo) {
    conditions.push({ assignedTo: query.assignedTo });
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const rx = new RegExp(escapeRegex(query.search.trim()), "i");
    conditions.push({
      $or: [{ name: rx }, { email: rx }, { company: rx }, { phone: rx }],
    });
  }

  return conditions.length ? { $and: conditions } : {};
};

const createLead = async (req, res) => {
  await assertCanAssign(req.body.assignedTo, req.user);

  const lead = await Lead.create({ ...pick(req.body, FIELDS), createdBy: req.user._id });
  res.status(201).json({ lead });
};

const getLeads = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
  const filter = buildFilter(req.query, req.user);

  const [leads, total] = await Promise.all([
    Lead.find(filter)
      .populate("assignedTo", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Lead.countDocuments(filter),
  ]);

  res.json({ leads, total, page, pages: Math.ceil(total / limit) });
};

const getLead = async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, ...leadAccessFilter(req.user) })
    .populate("assignedTo", "name email")
    .populate("createdBy", "name email");

  if (!lead) {
    res.status(404);
    throw new Error("Lead not found");
  }
  res.json({ lead });
};

const updateLead = async (req, res) => {
  const lead = await findAccessibleLead(req.params.id, req.user);
  await assertCanAssign(req.body.assignedTo, req.user);

  const oldStatus = lead.status;
  lead.set(pick(req.body, FIELDS));
  await lead.save();

  // Keep a history entry whenever the status changes
  if (lead.status !== oldStatus) {
    await Activity.create({
      lead: lead._id,
      type: "status_change",
      content: `Status changed from ${oldStatus} to ${lead.status}`,
      createdBy: req.user._id,
    });
  }

  res.json({ lead });
};

const deleteLead = async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) {
    res.status(404);
    throw new Error("Lead not found");
  }

  await Promise.all([
    Activity.deleteMany({ lead: lead._id }),
    Task.deleteMany({ lead: lead._id }),
    lead.deleteOne(),
  ]);

  res.json({ message: "Lead and its activities/tasks deleted" });
};

// CSV columns: name (required), email, phone, company, source, status
// Imported leads are created by (and therefore visible to) the importing user
const importLeads = async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("CSV file is required (form field name: file)");
  }

  try {
    const rows = await parseCSV(req.file.path);
    const valid = [];
    const skipped = [];

    rows.forEach((row, i) => {
      const rowNumber = i + 2; // +1 for header, +1 for 1-based
      const name = (row.name || "").trim();
      if (!name) {
        skipped.push({ row: rowNumber, reason: "name is required" });
        return;
      }

      const status = (row.status || "new").trim().toLowerCase();
      if (!Lead.STATUSES.includes(status)) {
        skipped.push({ row: rowNumber, reason: `invalid status "${row.status}"` });
        return;
      }

      valid.push({
        name,
        email: (row.email || "").trim(),
        phone: (row.phone || "").trim(),
        company: (row.company || "").trim(),
        source: (row.source || "").trim(),
        status,
        createdBy: req.user._id,
      });
    });

    const inserted = valid.length ? await Lead.insertMany(valid, { ordered: false }) : [];

    res.status(201).json({
      imported: inserted.length,
      failedValidation: valid.length - inserted.length,
      skipped,
    });
  } finally {
    await fs.unlink(req.file.path).catch(() => {});
  }
};

// Exports only the leads the user is allowed to see
const exportLeads = async (req, res) => {
  const leads = await Lead.find(buildFilter(req.query, req.user))
    .populate("assignedTo", "email")
    .sort({ createdAt: -1 })
    .lean();

  const rows = leads.map((l) => ({
    name: l.name,
    email: l.email,
    phone: l.phone,
    company: l.company,
    source: l.source,
    status: l.status,
    assignedTo: l.assignedTo?.email,
    createdAt: l.createdAt,
  }));

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="leads.csv"');
  res.send("\uFEFF" + toCSV(rows, EXPORT_COLUMNS));
};

module.exports = {
  createLead,
  getLeads,
  getLead,
  updateLead,
  deleteLead,
  importLeads,
  exportLeads,
};