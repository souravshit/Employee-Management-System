# 🏢 Employee Management System

A full-stack Employee Management System built with **MySQL**, **Node.js/Express**, and vanilla **HTML/CSS/JS**.

---

## 📦 Tech Stack

| Layer    | Technology                    |
|----------|-------------------------------|
| Database | MySQL 8.x                     |
| Backend  | Node.js + Express.js          |
| ORM      | mysql2 (native driver)        |
| Frontend | HTML5 + CSS3 + Vanilla JS     |

---

## 🗂️ Project Structure

```
employee-system/
├── schema.sql          # MySQL schema, triggers, views, stored procs, seed data
├── server.js           # Express REST API
├── package.json        # Node dependencies
├── .env                # Environment variables (DB credentials)
└── public/
    └── index.html      # Frontend (Single Page App)
```

---

## 🚀 Quick Start

### 1. Clone / Copy the project

```bash
cd employee-system
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

Edit `.env`:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=your_mysql_password
DB_NAME=employee_db
```

### 4. Create the database

```bash
mysql -u root -p < schema.sql
```

This will:
- Create `employee_db` database
- Create all tables (`employees`, `departments`, `audit_logs`)
- Create views, triggers, and stored procedures
- Insert sample departments and 12 sample employees

### 5. Start the server

```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 6. Open in browser

```
http://localhost:3000
```

---

## 📡 REST API Endpoints

### Employees

| Method | Endpoint                       | Description                    |
|--------|--------------------------------|--------------------------------|
| GET    | `/api/employees`               | List employees (paginated)     |
| GET    | `/api/employees/:id`           | Get single employee            |
| POST   | `/api/employees`               | Create employee                |
| PUT    | `/api/employees/:id`           | Update employee                |
| PATCH  | `/api/employees/:id/status`    | Quick status change            |
| DELETE | `/api/employees/:id`           | Delete employee                |

#### Query Parameters for GET /api/employees

| Param    | Type   | Default | Description               |
|----------|--------|---------|---------------------------|
| search   | string | ""      | Search name/email/code    |
| status   | string | ""      | active/inactive/on_leave  |
| dept_id  | int    | 0       | Filter by department      |
| page     | int    | 1       | Page number               |
| per_page | int    | 10      | Results per page          |
| sort     | string | created_at | Sort column            |
| order    | string | DESC    | ASC or DESC               |

### Departments

| Method | Endpoint               | Description            |
|--------|------------------------|------------------------|
| GET    | `/api/departments`     | List with stats        |
| GET    | `/api/departments/:id` | Single department      |
| POST   | `/api/departments`     | Create department      |
| PUT    | `/api/departments/:id` | Update department      |
| DELETE | `/api/departments/:id` | Delete department      |

### Other

| Method | Endpoint          | Description             |
|--------|-------------------|-------------------------|
| GET    | `/api/dashboard`  | Dashboard stats         |
| GET    | `/api/audit-logs` | Recent 50 audit entries |
| GET    | `/api/health`     | Server + DB health check|

---

## 🗃️ Database Schema

### Tables
- **employees** — main employee records
- **departments** — department master data
- **audit_logs** — automatic change tracking via triggers

### Views
- **vw_employees_full** — joined employee + department view
- **vw_department_stats** — aggregated stats per department

### Triggers
- `trg_emp_after_insert` — logs new employees
- `trg_emp_after_update` — logs field changes
- `trg_emp_after_delete` — logs deleted employees

### Stored Procedures
- `sp_get_employees(search, status, dept_id, page, per_page)` — paginated query
- `sp_dashboard_stats()` — aggregated dashboard numbers

---

## ✨ Features

- ✅ Full CRUD for Employees and Departments
- ✅ Real-time search and filtering
- ✅ Pagination with configurable page size
- ✅ Auto-generated employee codes (EMP0001, EMP0002…)
- ✅ Status management (Active / Inactive / On Leave)
- ✅ Automatic audit log via MySQL triggers
- ✅ Dashboard with workforce analytics
- ✅ Department statistics (headcount, avg salary)
- ✅ Dark-themed responsive UI
- ✅ Toast notifications
- ✅ Connection pooling (mysql2)

---

## 🔒 Notes

- Employee codes are auto-generated server-side
- Email must be unique across employees
- Deleting a department unlinks its employees (does NOT delete them)
- All DELETE operations are logged in `audit_logs`
