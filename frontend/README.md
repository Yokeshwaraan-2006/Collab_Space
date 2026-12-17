# CollabSpace Frontend

This is a plain HTML, CSS and vanilla JavaScript frontend.

Run the Spring Boot backend first on `http://localhost:8080`, then open `index.html` using VS Code Live Server (recommended) or a browser. The API base URL is configured at the top of `app.js`.


## Latest additions

- Notifications are stored in MySQL and displayed from the bell in the top bar.
- New task and project assignments notify the selected employee account.
- New employee HR / salary queries notify manager accounts.
- Employees can open HR / Salary queries, submit a query, and see only their own submissions and HR responses.
- Managers can view, update, and delete all HR / salary queries.
- Project assignment uses an active-employee dropdown. The selected employee name is stored in the existing `projects.team` field.

Hibernate uses `spring.jpa.hibernate.ddl-auto=update`, so the `notifications` table is created automatically when the backend starts.

### Database password

For safety, `application.properties` reads the MySQL password from the `DB_PASSWORD` environment variable. In PowerShell, set it before starting the backend:

```powershell
$env:DB_PASSWORD = "your-mysql-password"
cd D:\CollabSpace\backend
mvn spring-boot:run
```

The frontend remains plain HTML, CSS and JavaScript; the backend remains Spring Boot, Hibernate and MySQL.
