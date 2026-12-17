# CollabSpace
Intelligent Collaborative Project Management and Workload Optimization Platform

## Mandatory stack
- Frontend: HTML, CSS, vanilla JavaScript
- Backend: Core Java 17, Spring Boot 3.2.5
- ORM: Hibernate via Spring Data JPA
- Database: MySQL 8+
- Build: Maven

## Features included
- User registration and login (passwords hashed with BCrypt)
- Employee management with skills and workload
- Project management
- Task management and assignment
- Workload-aware employee recommendations
- Salary/HR query submission and tracking
- Dashboard summary
- Responsive frontend that calls the Spring Boot REST API

## Prerequisites
1. JDK 17
2. Maven 3.8+
3. MySQL Server 8+
4. A modern browser
5. Optional: Postman

## 1. Create the database
Open MySQL Workbench or MySQL command line and run:

```sql
CREATE DATABASE collabspace;
```

## 2. Configure the backend
Open `backend/src/main/resources/application.properties`.
Set your MySQL username and password, or define environment variables:
- `DB_USERNAME` (default: root)
- `DB_PASSWORD` (default: password)

## 3. Run Spring Boot
From the `backend` folder:

```powershell
mvn spring-boot:run
```

Backend URL: `http://localhost:8080`
Health check: `http://localhost:8080/api/health`

Hibernate is configured with `ddl-auto=update` for development. It creates/updates tables automatically. For production, use database migrations and `ddl-auto=validate`.

## 4. Run the frontend
Open `frontend/index.html` in a browser. For best results, use VS Code Live Server.
The frontend API base URL is `http://localhost:8080/api`. If you change the backend port, update `API_BASE` in `frontend/app.js`.

## First use
1. Register a user using the Register tab. This creates a login account.
2. Sign in.
3. Add employees, projects, and tasks.
4. Use Workload Recommendations to find suitable employees based on skills and current workload.
5. Submit HR/salary queries.

## REST API overview
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Register account |
| POST | `/api/auth/login` | Login |
| GET/POST | `/api/employees` | List/create employees |
| GET/PUT/DELETE | `/api/employees/{id}` | Read/update/delete employee |
| GET/POST | `/api/projects` | List/create projects |
| GET/PUT/DELETE | `/api/projects/{id}` | Read/update/delete project |
| GET/POST | `/api/tasks` | List/create tasks |
| GET/PUT/DELETE | `/api/tasks/{id}` | Read/update/delete task |
| GET/POST | `/api/queries` | List/create HR queries |
| GET/PUT/DELETE | `/api/queries/{id}` | Read/update/delete query |
| GET | `/api/dashboard/summary` | Dashboard totals |
| GET | `/api/recommendations?skills=java,mysql` | Skill/workload recommendations |

## Example request: create employee
```json
{
  "name": "Asha Kumar",
  "email": "asha@example.com",
  "department": "Engineering",
  "designation": "Developer",
  "skills": "Java, Spring Boot, MySQL",
  "experienceYears": 2,
  "workload": 35,
  "status": "ACTIVE"
}
```

## Important implementation note
This is a complete academic development starter with working CRUD and database integration. Registration/login is implemented with BCrypt password hashing, but API authorization/session-token enforcement is intentionally left as the next security-hardening step. Do not deploy it publicly with sensitive data until authentication and authorization are added to protected endpoints.


## Employee login and manager role

- All users sign in through the same login form. The backend returns each account's `role` (`MANAGER` or `EMPLOYEE`).
- To promote your existing account to manager, run this once in MySQL Workbench (replace the email with the account you registered):

```sql
USE collabspace;
UPDATE app_users SET role = 'MANAGER' WHERE email = 'your-manager-email@example.com';
SELECT full_name, email, role FROM app_users;
```

- Sign out and sign in again after changing the role. Managers can add an employee in Employee Management and use the new **Create login** action to set a temporary password. Employees sign in using that employee email and temporary password.
- Employee accounts see Dashboard and Tasks only. They can view tasks assigned to their employee name and update task status to In Progress or Done. Make sure the task Assignee text exactly matches the employee Full name.
- This is an academic prototype enhancement. The current app does not yet implement production-grade server-side authorization for every existing CRUD endpoint or expiring authenticated sessions. Do not expose it publicly until that security layer is added.


## Notification coverage

CollabSpace notifications cover task assignment/reassignment, task detail and status changes, progress updates, completion, removal, approaching and overdue deadlines; project assignment/team/status/progress changes, completion, removal, approaching and overdue deadlines; HR query submission, response and status updates; employee welcome/status changes; and workload threshold alerts (70% high, 90% critical, and recovery below 70%). Deadline reminders run daily at 9:00 AM using the server's local timezone and are sent once per deadline until the deadline is changed.
