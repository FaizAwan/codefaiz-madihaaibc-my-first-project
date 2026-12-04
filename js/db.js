/* ============================================================
   db.js - The data layer.
   All six tables live in localStorage as JSON arrays.
   Tables: students, classes, attendance, fees, exams, results
   Plus "users" for login accounts (passwords are hashed, never plain).
   ============================================================ */

const DB = (() => {
  const PREFIX = "cfsms_";

  // Read a table (returns an array)
  function read(table) {
    const raw = localStorage.getItem(PREFIX + table);
    return raw ? JSON.parse(raw) : [];
  }

  // Write a table (overwrites it)
  function write(table, rows) {
    localStorage.setItem(PREFIX + table, JSON.stringify(rows));
  }

  // Create a new unique id for a row
  function nextId(rows) {
    return rows.length ? Math.max(...rows.map(r => r.id)) + 1 : 1;
  }

  return { read, write, nextId };
})();

/* ---------- Grade helper: turns a percent into a grade ---------- */
function gradeFor(percent) {
  if (percent >= 90) return "A+";
  if (percent >= 80) return "A";
  if (percent >= 70) return "B";
  if (percent >= 60) return "C";
  if (percent >= 50) return "D";
  return "F";
}

/* ---------- Attendance % = present days / total days * 100 ---------- */
function attendancePercent(studentId) {
  const rows = DB.read("attendance").filter(a => a.studentId === studentId);
  if (rows.length === 0) return null;
  // Present and Late both count as attended; Leave counts as excused (not absent, not counted)
  const counted = rows.filter(r => r.status !== "Leave");
  if (counted.length === 0) return null;
  const attended = counted.filter(r => r.status === "Present" || r.status === "Late").length;
  return Math.round((attended / counted.length) * 1000) / 10; // one decimal place
}

/* ---------- Fees: total, paid, due for a student ---------- */
function feeSummary(studentId) {
  const rows = DB.read("fees").filter(f => f.studentId === studentId);
  const total = rows.reduce((s, f) => s + Number(f.amount), 0);
  const paid = rows.reduce((s, f) => s + Number(f.paid), 0);
  return { total, paid, due: total - paid };
}

/* ---------- Result: total marks, percent, grade, pass/fail for one exam row ---------- */
function resultFor(r, exam) {
  const total = Number(exam.totalMarks);
  const obtained = Number(r.marks);
  const percent = total > 0 ? Math.round((obtained / total) * 1000) / 10 : 0;
  const pass = obtained >= Number(exam.passMarks);
  return { percent, grade: gradeFor(percent), pass };
}

/* ---------- Seed: fill the database with demo data on first run ---------- */
async function seedIfEmpty() {
  if (localStorage.getItem("cfsms_seeded")) return;

  // Users (password hashes are filled in by auth.js when seeding)
  const demoUsers = [
    { id: 1, username: "admin", name: "Principal Admin", role: "admin", studentId: null },
    { id: 2, username: "teacher1", name: "Ms. Sara Khan", role: "teacher", studentId: null },
    { id: 3, username: "student1", name: "Ali Raza", role: "student", studentId: 1 },
    { id: 4, username: "parent1", name: "Mr. Raza Ahmed", role: "parent", studentId: 1 }
  ];
  const users = [];
  for (const u of demoUsers) {
    users.push({ ...u, ...(await Auth.makeCredentials("demo123")) });
  }
  DB.write("users", users);

  DB.write("classes", [
    { id: 1, name: "Grade 8", section: "A", teacher: "Ms. Sara Khan", capacity: 40 },
    { id: 2, name: "Grade 9", section: "B", teacher: "Mr. Imran Ali", capacity: 40 },
    { id: 3, name: "Grade 10", section: "A", teacher: "Mrs. Fatima Noor", capacity: 35 }
  ]);

  DB.write("students", [
    { id: 1, rollNo: "S-001", name: "Ali Raza", gender: "Male", dob: "2011-03-14", classId: 1, parentName: "Mr. Raza Ahmed", phone: "0300-1111111", address: "House 12, Lahore", admittedOn: "2023-04-01" },
    { id: 2, rollNo: "S-002", name: "Hina Malik", gender: "Female", dob: "2011-07-02", classId: 1, parentName: "Mr. Malik Hussain", phone: "0300-2222222", address: "Street 4, Karachi", admittedOn: "2023-04-01" },
    { id: 3, rollNo: "S-003", name: "Usman Tariq", gender: "Male", dob: "2010-11-20", classId: 2, parentName: "Mrs. Tariq Bibi", phone: "0300-3333333", address: "Block C, Islamabad", admittedOn: "2023-04-02" },
    { id: 4, rollNo: "S-004", name: "Zara Iqbal", gender: "Female", dob: "2009-01-09", classId: 3, parentName: "Mr. Iqbal Khan", phone: "0300-4444444", address: "Phase 5, Lahore", admittedOn: "2023-04-02" }
  ]);

  // Attendance: 10 school days for student 1 (8 Present, 1 Absent, 1 Late) -> 90%
  const days = ["2025-01-06","2025-01-07","2025-01-08","2025-01-09","2025-01-10","2025-01-13","2025-01-14","2025-01-15","2025-01-16","2025-01-17"];
  const statuses = ["Present","Present","Absent","Present","Present","Present","Late","Present","Present","Present"];
  const att = [];
  days.forEach((d, i) => att.push({ id: i + 1, studentId: 1, classId: 1, date: d, status: statuses[i] }));
  // Student 2: 8 days, 6 Present -> 75%
  const days2 = days.slice(0, 8);
  const st2 = ["Present","Absent","Present","Present","Absent","Present","Present","Present"];
  days2.forEach((d, i) => att.push({ id: 100 + i, studentId: 2, classId: 1, date: d, status: st2[i] }));
  DB.write("attendance", att);

  DB.write("fees", [
    { id: 1, studentId: 1, title: "Tuition - Jan", amount: 5000, paid: 5000, dueDate: "2025-01-10", challanNo: "CH-1001" },
    { id: 2, studentId: 1, title: "Tuition - Feb", amount: 5000, paid: 3000, dueDate: "2025-02-10", challanNo: "CH-1002" },
    { id: 3, studentId: 1, title: "Exam Fee", amount: 1500, paid: 0, dueDate: "2025-03-01", challanNo: "CH-1003" },
    { id: 4, studentId: 2, title: "Tuition - Jan", amount: 5000, paid: 5000, dueDate: "2025-01-10", challanNo: "CH-1004" },
    { id: 5, studentId: 3, title: "Tuition - Jan", amount: 5500, paid: 0, dueDate: "2025-01-10", challanNo: "CH-1005" }
  ]);

  DB.write("exams", [
    { id: 1, name: "Mid Term", subject: "Mathematics", classId: 1, date: "2025-02-20", totalMarks: 100, passMarks: 40 },
    { id: 2, name: "Mid Term", subject: "English", classId: 1, date: "2025-02-21", totalMarks: 100, passMarks: 40 },
    { id: 3, name: "Mid Term", subject: "Science", classId: 1, date: "2025-02-22", totalMarks: 50, passMarks: 20 }
  ]);

  DB.write("results", [
    { id: 1, examId: 1, studentId: 1, marks: 78 },
    { id: 2, examId: 2, studentId: 1, marks: 36 },
    { id: 3, examId: 3, studentId: 1, marks: 41 },
    { id: 4, examId: 1, studentId: 2, marks: 91 },
    { id: 5, examId: 2, studentId: 2, marks: 84 },
    { id: 6, examId: 3, studentId: 2, marks: 47 }
  ]);

  localStorage.setItem("cfsms_seeded", "1");
}