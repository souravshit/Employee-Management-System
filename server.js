// ============================================================
// EMPLOYEE MANAGEMENT SYSTEM — Express + MySQL Backend
// ============================================================
require("dotenv").config();
const express = require("express");
const mysql   = require("mysql2/promise");
const cors    = require("cors");
const path    = require("path");

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// ── DB Connection Pool ────────────────────────────────────────
const pool = mysql.createPool({
  host:              process.env.DB_HOST || "localhost",
  port:              process.env.DB_PORT || 3306,
  user:              process.env.DB_USER || "root",
  password:          process.env.DB_PASS || "",
  database:          process.env.DB_NAME || "employee_db",
  waitForConnections: true,
  connectionLimit:   10,
  queueLimit:        0,
});

// Helper to run queries
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

// ── Utility ───────────────────────────────────────────────────
function generateEmployeeCode(id) {
  return `EMP${String(id).padStart(4, "0")}`;
}

function apiResponse(res, data, message = "Success", status = 200) {
  return res.status(status).json({ success: true, message, data });
}

function apiError(res, message = "Error", status = 500, error = null) {
  console.error(`[API ERROR] ${message}`, error?.message || "");
  return res.status(status).json({ success: false, message, error: error?.message });
}

// ═══════════════════════════════════════════════════════════════
//  DEPARTMENTS ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/departments — list all departments with stats
app.get("/api/departments", async (req, res) => {
  try {
    const departments = await query("SELECT * FROM vw_department_stats ORDER BY department_name");
    apiResponse(res, departments);
  } catch (err) {
    apiError(res, "Failed to fetch departments", 500, err);
  }
});

// GET /api/departments/:id — get single department
app.get("/api/departments/:id", async (req, res) => {
  try {
    const rows = await query("SELECT * FROM departments WHERE id = ?", [req.params.id]);
    if (!rows.length) return apiError(res, "Department not found", 404);
    apiResponse(res, rows[0]);
  } catch (err) {
    apiError(res, "Failed to fetch department", 500, err);
  }
});

// POST /api/departments — create department
app.post("/api/departments", async (req, res) => {
  const { name, description } = req.body;
  if (!name) return apiError(res, "Department name is required", 400);
  try {
    const result = await query(
      "INSERT INTO departments (name, description) VALUES (?, ?)",
      [name.trim(), description || null]
    );
    const newDept = await query("SELECT * FROM departments WHERE id = ?", [result.insertId]);
    apiResponse(res, newDept[0], "Department created", 201);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return apiError(res, "Department name already exists", 409);
    apiError(res, "Failed to create department", 500, err);
  }
});

// PUT /api/departments/:id — update department
app.put("/api/departments/:id", async (req, res) => {
  const { name, description } = req.body;
  if (!name) return apiError(res, "Department name is required", 400);
  try {
    const result = await query(
      "UPDATE departments SET name = ?, description = ? WHERE id = ?",
      [name.trim(), description || null, req.params.id]
    );
    if (!result.affectedRows) return apiError(res, "Department not found", 404);
    const updated = await query("SELECT * FROM departments WHERE id = ?", [req.params.id]);
    apiResponse(res, updated[0], "Department updated");
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return apiError(res, "Department name already exists", 409);
    apiError(res, "Failed to update department", 500, err);
  }
});

// DELETE /api/departments/:id — delete department
app.delete("/api/departments/:id", async (req, res) => {
  try {
    // Unlink employees first
    await query("UPDATE employees SET department_id = NULL WHERE department_id = ?", [req.params.id]);
    const result = await query("DELETE FROM departments WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return apiError(res, "Department not found", 404);
    apiResponse(res, null, "Department deleted");
  } catch (err) {
    apiError(res, "Failed to delete department", 500, err);
  }
});

// ═══════════════════════════════════════════════════════════════
//  EMPLOYEES ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/employees — paginated, filtered list
app.get("/api/employees", async (req, res) => {
  try {
    const {
      search   = "",
      status   = "",
      dept_id  = "0",
      page     = "1",
      per_page = "10",
      sort     = "created_at",
      order    = "DESC",
    } = req.query;

    const allowedSort  = ["id", "first_name", "last_name", "email", "salary", "hire_date", "created_at", "status"];
    const allowedOrder = ["ASC", "DESC"];
    const safeSort  = allowedSort.includes(sort)   ? sort  : "created_at";
    const safeOrder = allowedOrder.includes(order.toUpperCase()) ? order.toUpperCase() : "DESC";

    const offset  = (parseInt(page) - 1) * parseInt(per_page);
    const limit   = parseInt(per_page);

    let sql    = "SELECT * FROM vw_employees_full WHERE 1=1";
    let params = [];

    if (search) {
      sql += " AND (full_name LIKE ? OR email LIKE ? OR employee_code LIKE ? OR job_title LIKE ?)";
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (status)           { sql += " AND status = ?";        params.push(status); }
    if (parseInt(dept_id)) { sql += " AND department_id = ?"; params.push(parseInt(dept_id)); }

    // Count total
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total FROM vw_employees_full WHERE 1=1${sql.split("WHERE 1=1")[1]}`,
      params
    );

    sql += ` ORDER BY ${safeSort} ${safeOrder} LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const employees = await query(sql, params);

    apiResponse(res, {
      employees,
      pagination: {
        total,
        page:     parseInt(page),
        per_page: limit,
        pages:    Math.ceil(total / limit),
      },
    });
  } catch (err) {
    apiError(res, "Failed to fetch employees", 500, err);
  }
});

// GET /api/employees/:id — single employee
app.get("/api/employees/:id", async (req, res) => {
  try {
    const rows = await query("SELECT * FROM vw_employees_full WHERE id = ?", [req.params.id]);
    if (!rows.length) return apiError(res, "Employee not found", 404);
    apiResponse(res, rows[0]);
  } catch (err) {
    apiError(res, "Failed to fetch employee", 500, err);
  }
});

// POST /api/employees — create employee
app.post("/api/employees", async (req, res) => {
  const {
    first_name, last_name, email, phone,
    department_id, job_title, salary, hire_date,
    status, gender, address, avatar_url,
  } = req.body;

  if (!first_name || !last_name || !email) {
    return apiError(res, "first_name, last_name and email are required", 400);
  }

  try {
    // Auto-generate employee code using next AUTO_INCREMENT
    const [{ next_id }] = await query(
      "SELECT AUTO_INCREMENT AS next_id FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'employees'"
    );
    const employee_code = generateEmployeeCode(next_id);

    const result = await query(
      `INSERT INTO employees
        (employee_code, first_name, last_name, email, phone, department_id,
         job_title, salary, hire_date, status, gender, address, avatar_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_code,
        first_name.trim(), last_name.trim(), email.trim().toLowerCase(),
        phone || null,
        department_id || null,
        job_title || null,
        parseFloat(salary) || 0,
        hire_date || null,
        status || "active",
        gender || null,
        address || null,
        avatar_url || null,
      ]
    );

    const newEmp = await query("SELECT * FROM vw_employees_full WHERE id = ?", [result.insertId]);
    apiResponse(res, newEmp[0], "Employee created successfully", 201);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return apiError(res, "Email already registered", 409);
    apiError(res, "Failed to create employee", 500, err);
  }
});

// PUT /api/employees/:id — update employee
app.put("/api/employees/:id", async (req, res) => {
  const {
    first_name, last_name, email, phone,
    department_id, job_title, salary, hire_date,
    status, gender, address, avatar_url,
  } = req.body;

  if (!first_name || !last_name || !email) {
    return apiError(res, "first_name, last_name and email are required", 400);
  }

  try {
    const result = await query(
      `UPDATE employees SET
        first_name    = ?, last_name  = ?, email         = ?, phone     = ?,
        department_id = ?, job_title  = ?, salary        = ?, hire_date = ?,
        status        = ?, gender     = ?, address       = ?, avatar_url = ?
       WHERE id = ?`,
      [
        first_name.trim(), last_name.trim(), email.trim().toLowerCase(),
        phone || null,
        department_id || null,
        job_title || null,
        parseFloat(salary) || 0,
        hire_date || null,
        status || "active",
        gender || null,
        address || null,
        avatar_url || null,
        req.params.id,
      ]
    );

    if (!result.affectedRows) return apiError(res, "Employee not found", 404);
    const updated = await query("SELECT * FROM vw_employees_full WHERE id = ?", [req.params.id]);
    apiResponse(res, updated[0], "Employee updated successfully");
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return apiError(res, "Email already in use by another employee", 409);
    apiError(res, "Failed to update employee", 500, err);
  }
});

// PATCH /api/employees/:id/status — quick status toggle
app.patch("/api/employees/:id/status", async (req, res) => {
  const { status } = req.body;
  const valid = ["active", "inactive", "on_leave"];
  if (!valid.includes(status)) return apiError(res, `Status must be one of: ${valid.join(", ")}`, 400);
  try {
    const result = await query("UPDATE employees SET status = ? WHERE id = ?", [status, req.params.id]);
    if (!result.affectedRows) return apiError(res, "Employee not found", 404);
    apiResponse(res, { id: parseInt(req.params.id), status }, "Status updated");
  } catch (err) {
    apiError(res, "Failed to update status", 500, err);
  }
});

// DELETE /api/employees/:id — delete employee
app.delete("/api/employees/:id", async (req, res) => {
  try {
    const result = await query("DELETE FROM employees WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return apiError(res, "Employee not found", 404);
    apiResponse(res, null, "Employee deleted successfully");
  } catch (err) {
    apiError(res, "Failed to delete employee", 500, err);
  }
});

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD & ANALYTICS
// ═══════════════════════════════════════════════════════════════

// GET /api/dashboard — summary stats
app.get("/api/dashboard", async (req, res) => {
  try {
    const [stats]      = await query("CALL sp_dashboard_stats()");
    const deptStats    = await query("SELECT * FROM vw_department_stats ORDER BY total_employees DESC");
    const recentHires  = await query(
      "SELECT * FROM vw_employees_full ORDER BY hire_date DESC LIMIT 5"
    );

    apiResponse(res, {
      stats:       stats[0],
      departments: deptStats,
      recent_hires: recentHires,
    });
  } catch (err) {
    apiError(res, "Failed to load dashboard", 500, err);
  }
});

// GET /api/audit-logs — recent audit trail
app.get("/api/audit-logs", async (req, res) => {
  try {
    const logs = await query(
      "SELECT * FROM audit_logs ORDER BY changed_at DESC LIMIT 50"
    );
    apiResponse(res, logs);
  } catch (err) {
    apiError(res, "Failed to fetch audit logs", 500, err);
  }
});

// ── Health check ──────────────────────────────────────────────
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ success: true, message: "Server and DB are healthy", timestamp: new Date() });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB connection failed", error: err.message });
  }
});

// ── Serve frontend ────────────────────────────────────────────
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀  Employee System running at http://localhost:${PORT}`);
  console.log(`📊  API base: http://localhost:${PORT}/api`);
});
