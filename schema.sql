-- ============================================================
-- EMPLOYEE MANAGEMENT SYSTEM - MySQL Schema
-- ============================================================

CREATE DATABASE IF NOT EXISTS employee_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE employee_db;

-- ------------------------------------------------------------
-- DEPARTMENTS TABLE
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- EMPLOYEES TABLE
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(20)  NOT NULL UNIQUE,
  first_name    VARCHAR(50)  NOT NULL,
  last_name     VARCHAR(50)  NOT NULL,
  email         VARCHAR(100) NOT NULL UNIQUE,
  phone         VARCHAR(20),
  department_id INT,
  job_title     VARCHAR(100),
  salary        DECIMAL(12, 2) DEFAULT 0.00,
  hire_date     DATE,
  status        ENUM('active', 'inactive', 'on_leave') DEFAULT 'active',
  gender        ENUM('male', 'female', 'other'),
  address       TEXT,
  avatar_url    VARCHAR(255),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_dept
    FOREIGN KEY (department_id)
    REFERENCES departments(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE,

  INDEX idx_status       (status),
  INDEX idx_department   (department_id),
  INDEX idx_email        (email),
  INDEX idx_employee_code (employee_code)
);

-- ------------------------------------------------------------
-- AUDIT LOG TABLE
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  table_name  VARCHAR(50)  NOT NULL,
  record_id   INT          NOT NULL,
  action      ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
  changed_by  VARCHAR(100) DEFAULT 'system',
  changed_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  old_data    JSON,
  new_data    JSON
);

-- ------------------------------------------------------------
-- TRIGGERS — auto audit on employees
-- ------------------------------------------------------------
DELIMITER $$

CREATE TRIGGER trg_emp_after_insert
AFTER INSERT ON employees
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (table_name, record_id, action, new_data)
  VALUES ('employees', NEW.id, 'INSERT',
    JSON_OBJECT(
      'employee_code', NEW.employee_code,
      'first_name',    NEW.first_name,
      'last_name',     NEW.last_name,
      'email',         NEW.email,
      'status',        NEW.status
    ));
END$$

CREATE TRIGGER trg_emp_after_update
AFTER UPDATE ON employees
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (table_name, record_id, action, old_data, new_data)
  VALUES ('employees', NEW.id, 'UPDATE',
    JSON_OBJECT(
      'first_name', OLD.first_name,
      'last_name',  OLD.last_name,
      'email',      OLD.email,
      'salary',     OLD.salary,
      'status',     OLD.status
    ),
    JSON_OBJECT(
      'first_name', NEW.first_name,
      'last_name',  NEW.last_name,
      'email',      NEW.email,
      'salary',     NEW.salary,
      'status',     NEW.status
    ));
END$$

CREATE TRIGGER trg_emp_after_delete
AFTER DELETE ON employees
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (table_name, record_id, action, old_data)
  VALUES ('employees', OLD.id, 'DELETE',
    JSON_OBJECT(
      'employee_code', OLD.employee_code,
      'first_name',    OLD.first_name,
      'last_name',     OLD.last_name,
      'email',         OLD.email
    ));
END$$

DELIMITER ;

-- ------------------------------------------------------------
-- VIEWS
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW vw_employees_full AS
SELECT
  e.id,
  e.employee_code,
  e.first_name,
  e.last_name,
  CONCAT(e.first_name, ' ', e.last_name) AS full_name,
  e.email,
  e.phone,
  e.job_title,
  e.salary,
  e.hire_date,
  e.status,
  e.gender,
  e.address,
  e.avatar_url,
  d.id   AS department_id,
  d.name AS department_name,
  e.created_at,
  e.updated_at
FROM employees e
LEFT JOIN departments d ON e.department_id = d.id;

CREATE OR REPLACE VIEW vw_department_stats AS
SELECT
  d.id,
  d.name AS department_name,
  COUNT(e.id)                          AS total_employees,
  SUM(CASE WHEN e.status = 'active'   THEN 1 ELSE 0 END) AS active_count,
  ROUND(AVG(e.salary), 2)              AS avg_salary,
  MAX(e.salary)                        AS max_salary,
  MIN(e.salary)                        AS min_salary
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
GROUP BY d.id, d.name;

-- ------------------------------------------------------------
-- STORED PROCEDURES
-- ------------------------------------------------------------
DELIMITER $$

-- Get paginated employee list
CREATE PROCEDURE sp_get_employees(
  IN p_search     VARCHAR(100),
  IN p_status     VARCHAR(20),
  IN p_dept_id    INT,
  IN p_page       INT,
  IN p_per_page   INT
)
BEGIN
  DECLARE v_offset INT DEFAULT (p_page - 1) * p_per_page;

  SELECT SQL_CALC_FOUND_ROWS *
  FROM vw_employees_full
  WHERE
    (p_search  IS NULL OR full_name LIKE CONCAT('%', p_search, '%') OR email LIKE CONCAT('%', p_search, '%') OR employee_code LIKE CONCAT('%', p_search, '%'))
    AND (p_status  IS NULL OR p_status  = '' OR status = p_status)
    AND (p_dept_id IS NULL OR p_dept_id = 0  OR department_id = p_dept_id)
  ORDER BY created_at DESC
  LIMIT p_per_page OFFSET v_offset;

  SELECT FOUND_ROWS() AS total;
END$$

-- Dashboard stats
CREATE PROCEDURE sp_dashboard_stats()
BEGIN
  SELECT
    COUNT(*)                                                    AS total_employees,
    SUM(CASE WHEN status = 'active'   THEN 1 ELSE 0 END)       AS active_employees,
    SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END)       AS inactive_employees,
    SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END)       AS on_leave_employees,
    ROUND(AVG(salary), 2)                                       AS avg_salary,
    SUM(salary)                                                 AS total_payroll,
    SUM(CASE WHEN hire_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) AS new_this_month
  FROM employees;
END$$

DELIMITER ;

-- ------------------------------------------------------------
-- SEED DATA — Departments
-- ------------------------------------------------------------
INSERT INTO departments (name, description) VALUES
  ('Engineering',      'Software development and technical operations'),
  ('Human Resources',  'Talent acquisition and employee relations'),
  ('Marketing',        'Brand, campaigns, and growth initiatives'),
  ('Finance',          'Accounting, budgeting, and financial planning'),
  ('Operations',       'Business processes and logistics'),
  ('Sales',            'Revenue generation and client relations'),
  ('Product',          'Product strategy and roadmap'),
  ('Design',           'UI/UX and brand design')
ON DUPLICATE KEY UPDATE name = name;

-- ------------------------------------------------------------
-- SEED DATA — Employees
-- ------------------------------------------------------------
INSERT INTO employees
  (employee_code, first_name, last_name, email, phone, department_id, job_title, salary, hire_date, status, gender)
VALUES
  ('EMP001', 'Arjun',   'Sharma',    'arjun.sharma@company.com',    '+91-9800000001', 1, 'Senior Software Engineer', 95000, '2021-03-15', 'active',   'male'),
  ('EMP002', 'Priya',   'Patel',     'priya.patel@company.com',     '+91-9800000002', 2, 'HR Manager',               72000, '2020-07-01', 'active',   'female'),
  ('EMP003', 'Rahul',   'Gupta',     'rahul.gupta@company.com',     '+91-9800000003', 3, 'Marketing Lead',           68000, '2022-01-10', 'active',   'male'),
  ('EMP004', 'Sneha',   'Verma',     'sneha.verma@company.com',     '+91-9800000004', 4, 'Financial Analyst',        75000, '2019-11-20', 'active',   'female'),
  ('EMP005', 'Vikram',  'Singh',     'vikram.singh@company.com',    '+91-9800000005', 5, 'Operations Manager',       80000, '2018-05-05', 'active',   'male'),
  ('EMP006', 'Deepika', 'Nair',      'deepika.nair@company.com',    '+91-9800000006', 6, 'Sales Executive',          58000, '2023-02-14', 'active',   'female'),
  ('EMP007', 'Amit',    'Kumar',     'amit.kumar@company.com',      '+91-9800000007', 7, 'Product Manager',          90000, '2020-09-01', 'active',   'male'),
  ('EMP008', 'Anjali',  'Mehta',     'anjali.mehta@company.com',    '+91-9800000008', 8, 'UI/UX Designer',           65000, '2021-06-20', 'on_leave', 'female'),
  ('EMP009', 'Ravi',    'Krishnan',  'ravi.krishnan@company.com',   '+91-9800000009', 1, 'DevOps Engineer',          88000, '2022-04-11', 'active',   'male'),
  ('EMP010', 'Kavya',   'Reddy',     'kavya.reddy@company.com',     '+91-9800000010', 1, 'Frontend Developer',       70000, '2023-07-03', 'active',   'female'),
  ('EMP011', 'Suresh',  'Iyer',      'suresh.iyer@company.com',     '+91-9800000011', 4, 'Chief Financial Officer',  150000,'2016-01-01', 'active',   'male'),
  ('EMP012', 'Meera',   'Joshi',     'meera.joshi@company.com',     '+91-9800000012', 3, 'Content Strategist',       55000, '2023-10-01', 'inactive', 'female')
ON DUPLICATE KEY UPDATE employee_code = employee_code;
