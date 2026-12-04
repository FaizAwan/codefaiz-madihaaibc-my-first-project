/* ============================================================
   pages.js - All feature screens.
   Each feature has: list + search + add + edit + delete + print.
   Calculations (fees, attendance %, marks, grades) come from db.js.
   ============================================================ */

const Pages = (() => {
  const { esc, toast, openModal, confirmBox } = UI;

  // ---------- helpers ----------
  const classLabel = id => {
    const c = DB.read("classes").find(x => x.id === id);
    return c ? `${c.name} ${c.section}` : "-";
  };
  const studentName = id => {
    const s = DB.read("students").find(x => x.id === id);
    return s ? s.name : "-";
  };
  const money = n => "Rs. " + Number(n).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const todayISO = () => new Date().toISOString().slice(0, 10);

  // Build the "search + add" toolbar used on every list page
  function toolbar(placeholder, addLabel, addFn) {
    return `
      <div class="toolbar">
        <input class="search" id="q" type="search" placeholder="${placeholder}" />
        <div class="actions">
          ${addFn ? `<button class="btn btn-primary" id="add-btn">+ ${addLabel}</button>` : ""}
          <button class="btn btn-light no-print" onclick="window.print()">🖨 Print</button>
        </div>
      </div>`;
  }

  // Wire the search box so typing filters table rows live
  function wireSearch(container, rowSelector = "tbody tr") {
    const q = container.querySelector("#q");
    if (!q) return;
    q.addEventListener("input", () => {
      const term = q.value.trim().toLowerCase();
      container.querySelectorAll(rowSelector).forEach(tr => {
        tr.style.display = tr.textContent.toLowerCase().includes(term) ? "" : "none";
      });
    });
  }

  // =========================================================
  // DASHBOARDS
  // =========================================================

  function dashboardAdmin() {
    const students = DB.read("students");
    const classes = DB.read("classes");
    const fees = DB.read("fees");
    const att = DB.read("attendance");
    const results = DB.read("results");
    const exams = DB.read("exams");

    const totalFees = fees.reduce((s, f) => s + Number(f.amount), 0);
    const paidFees = fees.reduce((s, f) => s + Number(f.paid), 0);
    const dueFees = totalFees - paidFees;

    const presentCount = att.filter(a => a.status === "Present" || a.status === "Late").length;
    const countedAtt = att.filter(a => a.status !== "Leave").length;
    const schoolAttPct = countedAtt ? ((presentCount / countedAtt) * 100).toFixed(1) : "0.0";

    const passCount = results.filter(r => resultFor(r, exams.find(e => e.id === r.examId)).pass).length;
    const passPct = results.length ? ((passCount / results.length) * 100).toFixed(1) : "0.0";

    return `
      <div class="grid grid-4">
        ${statCard("Students", students.length, "")}
        ${statCard("Classes", classes.length, "green")}
        ${statCard("Fees Collected", money(paidFees), "green")}
        ${statCard("Fees Due", money(dueFees), "red")}
        ${statCard("School Attendance", schoolAttPct + "%", "orange")}
        ${statCard("Exam Pass Rate", passPct + "%", "green")}
        ${statCard("Total Fee Billed", money(totalFees), "")}
        ${statCard("Exams Scheduled", exams.length, "orange")}
      </div>
      <div class="card" style="margin-top:18px">
        <h3>Students per class</h3>
        ${classTable(classes, students)}
      </div>`;
  }

  function classTable(classes, students) {
    if (!classes.length) return `<p class="empty">No classes yet.</p>`;
    return `<div class="table-wrap"><table><thead><tr><th>Class</th><th>Teacher</th><th class="num">Students</th><th class="num">Capacity</th></tr></thead><tbody>
      ${classes.map(c => `<tr><td>${esc(c.name)} ${esc(c.section)}</td><td>${esc(c.teacher)}</td>
      <td class="num">${students.filter(s => s.classId === c.id).length}</td><td class="num">${c.capacity}</td></tr>`).join("")}
      </tbody></table></div>`;
  }

  function statCard(label, value, color) {
    return `<div class="card stat ${color}"><div class="label">${label}</div><div class="value">${value}</div></div>`;
  }

  function dashboardTeacher(session) {
    const classes = DB.read("classes").filter(c => c.teacher === session.name);
    const classIds = classes.map(c => c.id);
    const students = DB.read("students").filter(s => classIds.includes(s.classId));
    const att = DB.read("attendance").filter(a => classIds.includes(a.classId));
    const counted = att.filter(a => a.status !== "Leave");
    const attended = counted.filter(a => a.status === "Present" || a.status === "Late").length;
    const pct = counted.length ? ((attended / counted.length) * 100).toFixed(1) : "0.0";
    return `
      <div class="grid grid-3">
        ${statCard("My Classes", classes.length, "")}
        ${statCard("My Students", students.length, "green")}
        ${statCard("My Class Attendance", pct + "%", "orange")}
      </div>
      <div class="card" style="margin-top:18px"><h3>My classes</h3>${classTable(classes, students)}</div>`;
  }

  function dashboardStudent(session) {
    const s = DB.read("students").find(x => x.id === session.studentId);
    if (!s) return `<p class="empty">No student profile linked.</p>`;
    const fee = feeSummary(s.id);
    const att = attendancePercent(s.id);
    return `
      <div class="grid grid-3">
        ${statCard("My Attendance", att === null ? "N/A" : att + "%", att !== null && att < 75 ? "red" : "green")}
        ${statCard("Fees Due", money(fee.due), fee.due > 0 ? "red" : "green")}
        ${statCard("My Class", classLabel(s.classId), "")}
      </div>
      <div class="card" style="margin-top:18px">
        <h3>Welcome, ${esc(s.name)}</h3>
        <p class="muted">Roll No: ${esc(s.rollNo)} · Use the menu to see your attendance, fees, exams and result card.</p>
      </div>`;
  }

  function dashboardParent(session) {
    const s = DB.read("students").find(x => x.id === session.studentId);
    if (!s) return `<p class="empty">No child linked to this account.</p>`;
    const fee = feeSummary(s.id);
    const att = attendancePercent(s.id);
    return `
      <div class="grid grid-3">
        ${statCard("Child", esc(s.name), "")}
        ${statCard("Attendance", att === null ? "N/A" : att + "%", att !== null && att < 75 ? "red" : "green")}
        ${statCard("Fees Due", money(fee.due), fee.due > 0 ? "red" : "green")}
      </div>
      <div class="card" style="margin-top:18px"><p class="muted">View your child's challans, attendance and result card from the menu.</p></div>`;
  }

  // =========================================================
  // ADMISSIONS (students) - full CRUD
  // =========================================================

  function studentsPage(container, opts = {}) {
    const isAdmin = opts.readOnly !== true;
    const render = () => {
      const rows = DB.read("students");
      container.innerHTML = `
        ${toolbar("Search by name, roll no, parent, phone...", "New Admission", isAdmin)}
        <div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Roll No</th><th>Name</th><th>Gender</th><th>Class</th><th>Parent</th><th>Phone</th><th>Admitted</th>${isAdmin ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody>${rows.length ? rows.map(s => `<tr>
            <td>${esc(s.rollNo)}</td><td>${esc(s.name)}</td><td>${esc(s.gender)}</td>
            <td>${esc(classLabel(s.classId))}</td><td>${esc(s.parentName)}</td><td>${esc(s.phone)}</td><td>${esc(s.admittedOn)}</td>
            ${isAdmin ? `<td><button class="btn btn-small btn-light" data-edit="${s.id}">Edit</button>
              <button class="btn btn-small btn-danger" data-del="${s.id}">Delete</button></td>` : ""}
          </tr>`).join("") : `<tr><td colspan="8" class="empty">No students found.</td></tr>`}</tbody>
        </table></div></div>`;
      wireSearch(container);
      if (isAdmin) {
        container.querySelector("#add-btn").onclick = () => openStudentForm(null, render);
        container.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openStudentForm(+b.dataset.edit, render));
        container.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
          if (!confirmBox("Delete this student and their attendance, fees and results?")) return;
          const id = +b.dataset.del;
          DB.write("students", DB.read("students").filter(s => s.id !== id));
          DB.write("attendance", DB.read("attendance").filter(a => a.studentId !== id));
          DB.write("fees", DB.read("fees").filter(f => f.studentId !== id));
          DB.write("results", DB.read("results").filter(r => r.studentId !== id));
          toast("Student deleted", "ok"); render();
        });
      }
    };
    render();
  }

  function openStudentForm(id, done) {
    const all = DB.read("students");
    const existing = id ? all.find(s => s.id === id) : null;
    openModal({
      title: existing ? "Edit Student" : "New Admission",
      values: existing || { admittedOn: todayISO() },
      saveLabel: existing ? "Update" : "Admit",
      fields: [
        { name: "name", label: "Full name", required: true },
        { name: "rollNo", label: "Roll No", required: true, placeholder: "S-005" },
        { name: "gender", label: "Gender", type: "select", required: true, options: ["Male", "Female", "Other"] },
        { name: "dob", label: "Date of birth", type: "date" },
        { name: "classId", label: "Class", type: "select", required: true,
          options: DB.read("classes").map(c => ({ value: c.id, label: `${c.name} ${c.section}` })) },
        { name: "parentName", label: "Parent name", required: true },
        { name: "phone", label: "Phone" },
        { name: "admittedOn", label: "Admission date", type: "date" },
        { name: "address", label: "Address", type: "textarea", full: true }
      ],
      onSave: data => {
        const rows = DB.read("students");
        if (rows.some(s => s.rollNo === data.rollNo.trim() && s.id !== id)) return "Roll No already exists";
        const row = { ...data, classId: +data.classId };
        if (existing) {
          Object.assign(existing, row);
          DB.write("students", rows);
        } else {
          rows.push({ id: DB.nextId(rows), ...row });
          DB.write("students", rows);
        }
        toast("Saved", "ok"); done();
      }
    });
  }

  // =========================================================
  // CLASSES - full CRUD
  // =========================================================

  function classesPage(container) {
    const render = () => {
      const rows = DB.read("classes");
      const students = DB.read("students");
      container.innerHTML = `
        ${toolbar("Search class or teacher...", "New Class", true)}
        <div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Class</th><th>Section</th><th>Class Teacher</th><th class="num">Students</th><th class="num">Capacity</th><th>Actions</th></tr></thead>
          <tbody>${rows.length ? rows.map(c => `<tr>
            <td>${esc(c.name)}</td><td>${esc(c.section)}</td><td>${esc(c.teacher)}</td>
            <td class="num">${students.filter(s => s.classId === c.id).length}</td><td class="num">${c.capacity}</td>
            <td><button class="btn btn-small btn-light" data-edit="${c.id}">Edit</button>
            <button class="btn btn-small btn-danger" data-del="${c.id}">Delete</button></td></tr>`).join("")
          : `<tr><td colspan="6" class="empty">No classes.</td></tr>`}</tbody></table></div></div>`;
      wireSearch(container);
      container.querySelector("#add-btn").onclick = () => openClassForm(null, render);
      container.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openClassForm(+b.dataset.edit, render));
      container.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
        const id = +b.dataset.del;
        if (DB.read("students").some(s => s.classId === id)) { toast("Class has students. Move them first.", "bad"); return; }
        if (!confirmBox("Delete this class?")) return;
        DB.write("classes", DB.read("classes").filter(c => c.id !== id));
        toast("Class deleted", "ok"); render();
      });
    };
    render();
  }

  function openClassForm(id, done) {
    const rows = DB.read("classes");
    const existing = id ? rows.find(c => c.id === id) : null;
    openModal({
      title: existing ? "Edit Class" : "New Class",
      values: existing || {},
      fields: [
        { name: "name", label: "Class name", required: true, placeholder: "Grade 7" },
        { name: "section", label: "Section", required: true, placeholder: "A" },
        { name: "teacher", label: "Class teacher", required: true },
        { name: "capacity", label: "Capacity", type: "number", min: 1, required: true }
      ],
      onSave: data => {
        const row = { ...data, capacity: +data.capacity };
        if (existing) Object.assign(existing, row);
        else rows.push({ id: DB.nextId(rows), ...row });
        DB.write("classes", rows);
        toast("Saved", "ok"); done();
      }
    });
  }

  // =========================================================
  // ATTENDANCE - full CRUD, per-student %
  // =========================================================

  function attendancePage(container, opts = {}) {
    const canEdit = opts.readOnly !== true;
    const studentFilter = opts.studentId ?? null;

    const render = () => {
      let rows = DB.read("attendance");
      if (studentFilter) rows = rows.filter(a => a.studentId === studentFilter);
      const students = DB.read("students").filter(s => !studentFilter || s.id === studentFilter);

      // Attendance % summary per student (correct formula, see db.js)
      const summary = students.map(s => {
        const pct = attendancePercent(s.id);
        const cls = pct === null ? "" : pct >= 75 ? "badge-present" : "badge-absent";
        return `<tr><td>${esc(s.name)}</td><td>${esc(s.rollNo)}</td>
          <td class="num">${rows.filter(a => a.studentId === s.id).length}</td>
          <td class="num"><span class="badge ${cls}">${pct === null ? "N/A" : pct.toFixed(1) + "%"}</span></td></tr>`;
      }).join("");

      container.innerHTML = `
        ${toolbar("Search by date, status or student...", "Mark Attendance", canEdit)}
        <div class="card"><h3>Attendance % per student</h3><p class="muted">Formula: (Present + Late) / (total days excluding Leave) x 100. Below 75% is shown in red.</p>
          <div class="table-wrap"><table><thead><tr><th>Student</th><th>Roll</th><th class="num">Days</th><th class="num">Attendance %</th></tr></thead>
          <tbody>${summary || `<tr><td colspan="4" class="empty">No students.</td></tr>`}</tbody></table></div></div>
        <div class="card"><h3>Attendance records</h3><div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Student</th><th>Class</th><th>Status</th>${canEdit ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody>${rows.length ? rows.sort((a, b) => b.date.localeCompare(a.date)).map(a => `<tr>
            <td>${esc(a.date)}</td><td>${esc(studentName(a.studentId))}</td><td>${esc(classLabel(a.classId))}</td>
            <td><span class="badge badge-${a.status.toLowerCase()}">${esc(a.status)}</span></td>
            ${canEdit ? `<td><button class="btn btn-small btn-light" data-edit="${a.id}">Edit</button>
            <button class="btn btn-small btn-danger" data-del="${a.id}">Delete</button></td>` : ""}</tr>`).join("")
          : `<tr><td colspan="5" class="empty">No attendance yet.</td></tr>`}</tbody></table></div></div>`;
      wireSearch(container, ".card:last-child tbody tr");
      if (canEdit) {
        container.querySelector("#add-btn").onclick = () => openAttendanceForm(null, render);
        container.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openAttendanceForm(+b.dataset.edit, render));
        container.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
          if (!confirmBox("Delete this attendance record?")) return;
          DB.write("attendance", DB.read("attendance").filter(a => a.id !== +b.dataset.del));
          toast("Deleted", "ok"); render();
        });
      }
    };
    render();
  }

  function openAttendanceForm(id, done) {
    const rows = DB.read("attendance");
    const existing = id ? rows.find(a => a.id === id) : null;
    openModal({
      title: existing ? "Edit Attendance" : "Mark Attendance",
      values: existing || { date: todayISO(), status: "Present" },
      fields: [
        { name: "date", label: "Date", type: "date", required: true },
        { name: "classId", label: "Class", type: "select", required: true,
          options: DB.read("classes").map(c => ({ value: c.id, label: `${c.name} ${c.section}` })) },
        { name: "studentId", label: "Student", type: "select", required: true,
          options: DB.read("students").map(s => ({ value: s.id, label: `${s.name} (${s.rollNo})` })) },
        { name: "status", label: "Status", type: "select", required: true, options: ["Present", "Absent", "Late", "Leave"] }
      ],
      onSave: data => {
        const sid = +data.studentId;
        // One record per student per date
        const dup = rows.find(a => a.studentId === sid && a.date === data.date && a.id !== id);
        if (dup) return "Attendance already marked for this student on this date";
        const row = { ...data, studentId: sid, classId: +data.classId };
        if (existing) Object.assign(existing, row);
        else rows.push({ id: DB.nextId(rows), ...row });
        DB.write("attendance", rows);
        toast("Saved", "ok"); done();
      }
    });
  }

  // =========================================================
  // FEES & CHALLANS - full CRUD, totals, print challan
  // =========================================================

  function feesPage(container, opts = {}) {
    const canEdit = opts.readOnly !== true;
    const studentFilter = opts.studentId ?? null;

    const render = () => {
      let rows = DB.read("fees");
      if (studentFilter) rows = rows.filter(f => f.studentId === studentFilter);
      const total = rows.reduce((s, f) => s + Number(f.amount), 0);
      const paid = rows.reduce((s, f) => s + Number(f.paid), 0);
      const due = total - paid;

      const statusOf = f => {
        if (Number(f.paid) >= Number(f.amount)) return ["paid", "Paid"];
        if (Number(f.paid) > 0) return ["partial", "Partial"];
        return ["unpaid", "Unpaid"];
      };

      container.innerHTML = `
        ${toolbar("Search challan no, title or student...", "New Challan", canEdit)}
        <div class="grid grid-3" style="margin-bottom:16px">
          ${statCard("Total Billed", money(total), "")}
          ${statCard("Total Paid", money(paid), "green")}
          ${statCard("Total Due", money(due), "red")}
        </div>
        <div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Challan</th><th>Student</th><th>Title</th><th>Due Date</th><th class="num">Amount</th><th class="num">Paid</th><th class="num">Balance</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${rows.length ? rows.map(f => {
            const [cls, label] = statusOf(f);
            const balance = Number(f.amount) - Number(f.paid);
            return `<tr>
              <td>${esc(f.challanNo)}</td><td>${esc(studentName(f.studentId))}</td><td>${esc(f.title)}</td><td>${esc(f.dueDate)}</td>
              <td class="num">${money(f.amount)}</td><td class="num">${money(f.paid)}</td><td class="num">${money(balance)}</td>
              <td><span class="badge badge-${cls}">${label}</span></td>
              <td><a class="btn btn-small btn-success" href="#challan/${f.id}">Challan</a>
              ${canEdit ? `<button class="btn btn-small btn-light" data-edit="${f.id}">Edit</button>
              <button class="btn btn-small btn-danger" data-del="${f.id}">Delete</button>` : ""}</td></tr>`;
          }).join("") : `<tr><td colspan="9" class="empty">No fee records.</td></tr>`}
          <tr class="total-row"><td colspan="4">TOTAL</td><td class="num">${money(total)}</td><td class="num">${money(paid)}</td><td class="num">${money(due)}</td><td colspan="2"></td></tr>
          </tbody></table></div></div>`;
      wireSearch(container, "tbody tr:not(.total-row)");
      if (canEdit) {
        container.querySelector("#add-btn").onclick = () => openFeeForm(null, render);
        container.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openFeeForm(+b.dataset.edit, render));
        container.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
          if (!confirmBox("Delete this challan?")) return;
          DB.write("fees", DB.read("fees").filter(f => f.id !== +b.dataset.del));
          toast("Deleted", "ok"); render();
        });
      }
    };
    render();
  }

  function nextChallanNo() {
    const rows = DB.read("fees");
    const nums = rows.map(f => parseInt(String(f.challanNo).replace(/\D/g, ""), 10)).filter(n => !isNaN(n));
    return "CH-" + ((nums.length ? Math.max(...nums) : 1000) + 1);
  }

  function openFeeForm(id, done) {
    const rows = DB.read("fees");
    const existing = id ? rows.find(f => f.id === id) : null;
    openModal({
      title: existing ? "Edit Challan" : "New Challan",
      values: existing || { challanNo: nextChallanNo(), paid: 0, dueDate: todayISO() },
      fields: [
        { name: "challanNo", label: "Challan No", required: true },
        { name: "studentId", label: "Student", type: "select", required: true,
          options: DB.read("students").map(s => ({ value: s.id, label: `${s.name} (${s.rollNo})` })) },
        { name: "title", label: "Fee title", required: true, placeholder: "Tuition - Mar" },
        { name: "amount", label: "Amount (Rs.)", type: "number", min: 0, step: "0.01", required: true },
        { name: "paid", label: "Amount paid (Rs.)", type: "number", min: 0, step: "0.01", required: true },
        { name: "dueDate", label: "Due date", type: "date", required: true }
      ],
      onSave: data => {
        const amount = Number(data.amount), paid = Number(data.paid);
        if (paid > amount) return "Paid amount cannot be more than the fee amount";
        if (rows.some(f => f.challanNo === data.challanNo.trim() && f.id !== id)) return "Challan No already exists";
        const row = { ...data, studentId: +data.studentId, amount, paid };
        if (existing) Object.assign(existing, row);
        else rows.push({ id: DB.nextId(rows), ...row });
        DB.write("fees", rows);
        toast("Saved", "ok"); done();
      }
    });
  }

  // =========================================================
  // EXAMS - full CRUD
  // =========================================================

  function examsPage(container, opts = {}) {
    const canEdit = opts.readOnly !== true;
    const render = () => {
      const rows = DB.read("exams");
      container.innerHTML = `
        ${toolbar("Search exam name, subject or class...", "New Exam", canEdit)}
        <div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Exam</th><th>Subject</th><th>Class</th><th>Date</th><th class="num">Total</th><th class="num">Pass</th>${canEdit ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody>${rows.length ? rows.map(e => `<tr>
            <td>${esc(e.name)}</td><td>${esc(e.subject)}</td><td>${esc(classLabel(e.classId))}</td><td>${esc(e.date)}</td>
            <td class="num">${e.totalMarks}</td><td class="num">${e.passMarks}</td>
            ${canEdit ? `<td><a class="btn btn-small btn-success" href="#marks/${e.id}">Enter marks</a>
            <button class="btn btn-small btn-light" data-edit="${e.id}">Edit</button>
            <button class="btn btn-small btn-danger" data-del="${e.id}">Delete</button></td>` : ""}</tr>`).join("")
          : `<tr><td colspan="7" class="empty">No exams.</td></tr>`}</tbody></table></div></div>`;
      wireSearch(container);
      if (canEdit) {
        container.querySelector("#add-btn").onclick = () => openExamForm(null, render);
        container.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openExamForm(+b.dataset.edit, render));
        container.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
          if (!confirmBox("Delete this exam and its marks?")) return;
          const id = +b.dataset.del;
          DB.write("exams", DB.read("exams").filter(e => e.id !== id));
          DB.write("results", DB.read("results").filter(r => r.examId !== id));
          toast("Deleted", "ok"); render();
        });
      }
    };
    render();
  }

  function openExamForm(id, done) {
    const rows = DB.read("exams");
    const existing = id ? rows.find(e => e.id === id) : null;
    openModal({
      title: existing ? "Edit Exam" : "New Exam",
      values: existing || { date: todayISO(), totalMarks: 100, passMarks: 40 },
      fields: [
        { name: "name", label: "Exam name", required: true, placeholder: "Mid Term" },
        { name: "subject", label: "Subject", required: true },
        { name: "classId", label: "Class", type: "select", required: true,
          options: DB.read("classes").map(c => ({ value: c.id, label: `${c.name} ${c.section}` })) },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "totalMarks", label: "Total marks", type: "number", min: 1, required: true },
        { name: "passMarks", label: "Pass marks", type: "number", min: 0, required: true }
      ],
      onSave: data => {
        const total = Number(data.totalMarks), pass = Number(data.passMarks);
        if (pass > total) return "Pass marks cannot be more than total marks";
        const row = { ...data, classId: +data.classId, totalMarks: total, passMarks: pass };
        if (existing) Object.assign(existing, row);
        else rows.push({ id: DB.nextId(rows), ...row });
        DB.write("exams", rows);
        toast("Saved", "ok"); done();
      }
    });
  }

  // =========================================================
  // RESULTS - enter marks per exam, correct calculation, CRUD
  // =========================================================

  // Marks entry page for one exam: one input per student in that class
  function marksPage(container, examId) {
    const exam = DB.read("exams").find(e => e.id === examId);
    if (!exam) { container.innerHTML = `<p class="empty">Exam not found.</p>`; return; }
    const students = DB.read("students").filter(s => s.classId === exam.classId);
    const results = DB.read("results");

    container.innerHTML = `
      <div class="card">
        <h3>${esc(exam.name)} - ${esc(exam.subject)}</h3>
        <p class="muted">Total marks: ${exam.totalMarks} · Pass marks: ${exam.passMarks} · Class: ${esc(classLabel(exam.classId))}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Roll</th><th>Marks obtained</th><th class="num">%</th><th>Grade</th><th>Result</th></tr></thead>
          <tbody>${students.length ? students.map(s => {
            const r = results.find(x => x.examId === examId && x.studentId === s.id);
            const marks = r ? r.marks : "";
            return `<tr data-sid="${s.id}">
              <td>${esc(s.name)}</td><td>${esc(s.rollNo)}</td>
              <td><input type="number" min="0" max="${exam.totalMarks}" step="0.5" value="${marks}" class="marks-input" style="max-width:120px" /></td>
              <td class="num" data-pct>-</td><td data-grade>-</td><td data-status>-</td></tr>`;
          }).join("") : `<tr><td colspan="6" class="empty">No students in this class.</td></tr>`}</tbody>
        </table></div>
        <div class="modal-footer"><a class="btn btn-light" href="#exams">Back</a>
          <button class="btn btn-primary" id="save-marks">Save marks</button></div>
      </div>`;

    // Live calculation: updates % grade pass/fail as you type
    const refresh = tr => {
      const val = tr.querySelector(".marks-input").value;
      if (val === "") { tr.querySelector("[data-pct]").textContent = "-"; tr.querySelector("[data-grade]").textContent = "-"; tr.querySelector("[data-status]").innerHTML = "-"; return; }
      const res = resultFor({ marks: val }, exam);
      tr.querySelector("[data-pct]").textContent = res.percent + "%";
      tr.querySelector("[data-grade]").textContent = res.grade;
      tr.querySelector("[data-status]").innerHTML = `<span class="badge ${res.pass ? "badge-pass" : "badge-fail"}">${res.pass ? "Pass" : "Fail"}</span>`;
    };
    container.querySelectorAll("tbody tr[data-sid]").forEach(tr => {
      refresh(tr);
      tr.querySelector(".marks-input").addEventListener("input", () => refresh(tr));
    });

    container.querySelector("#save-marks").onclick = () => {
      const all = DB.read("results");
      let error = null;
      container.querySelectorAll("tbody tr[data-sid]").forEach(tr => {
        if (error) return;
        const sid = +tr.dataset.sid;
        const val = tr.querySelector(".marks-input").value;
        const idx = all.findIndex(r => r.examId === examId && r.studentId === sid);
        if (val === "") {
          if (idx >= 0) all.splice(idx, 1);
          return;
        }
        const m = Number(val);
        if (m < 0 || m > exam.totalMarks) { error = `Marks must be between 0 and ${exam.totalMarks}`; return; }
        if (idx >= 0) all[idx].marks = m;
        else all.push({ id: DB.nextId(all), examId, studentId: sid, marks: m });
      });
      if (error) { toast(error, "bad"); return; }
      DB.write("results", all);
      toast("Marks saved", "ok");
    };
  }

  // Results list + result card per student
  function resultsPage(container, opts = {}) {
    const studentFilter = opts.studentId ?? null;
    const render = () => {
      const exams = DB.read("exams");
      let results = DB.read("results");
      if (studentFilter) results = results.filter(r => r.studentId === studentFilter);
      container.innerHTML = `
        ${toolbar("Search student, subject or exam...", "", false)}
        <div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Exam</th><th>Subject</th><th class="num">Marks</th><th class="num">Total</th><th class="num">%</th><th>Grade</th><th>Result</th><th>Card</th></tr></thead>
          <tbody>${results.length ? results.map(r => {
            const e = exams.find(x => x.id === r.examId); if (!e) return "";
            const res = resultFor(r, e);
            return `<tr><td>${esc(studentName(r.studentId))}</td><td>${esc(e.name)}</td><td>${esc(e.subject)}</td>
              <td class="num">${r.marks}</td><td class="num">${e.totalMarks}</td><td class="num">${res.percent}%</td><td>${res.grade}</td>
              <td><span class="badge ${res.pass ? "badge-pass" : "badge-fail"}">${res.pass ? "Pass" : "Fail"}</span></td>
              <td><a class="btn btn-small btn-success" href="#card/${r.studentId}">Result card</a></td></tr>`;
          }).join("") : `<tr><td colspan="9" class="empty">No results yet.</td></tr>`}</tbody></table></div></div>`;
      wireSearch(container);
    };
    render();
  }

  // Result card: all exams of one student, totals and overall % (printable)
  function resultCard(container, studentId) {
    const s = DB.read("students").find(x => x.id === studentId);
    if (!s) { container.innerHTML = `<p class="empty">Student not found.</p>`; return; }
    const exams = DB.read("exams");
    const results = DB.read("results").filter(r => r.studentId === studentId);
    let got = 0, out = 0, failed = 0;
    const lines = results.map(r => {
      const e = exams.find(x => x.id === r.examId); if (!e) return "";
      const res = resultFor(r, e);
      got += Number(r.marks); out += Number(e.totalMarks);
      if (!res.pass) failed++;
      return `<tr><td>${esc(e.subject)}</td><td>${esc(e.name)}</td><td class="num">${e.totalMarks}</td><td class="num">${e.passMarks}</td>
        <td class="num">${r.marks}</td><td class="num">${res.percent}%</td><td>${res.grade}</td>
        <td><span class="badge ${res.pass ? "badge-pass" : "badge-fail"}">${res.pass ? "Pass" : "Fail"}</span></td></tr>`;
    }).join("");
    const overall = out ? Math.round((got / out) * 1000) / 10 : 0;
    container.innerHTML = `
      <div class="no-print" style="margin-bottom:14px;display:flex;gap:8px"><button class="btn btn-primary" onclick="window.print()">🖨 Print result card</button></div>
      <div class="paper">
        <div class="paper-head"><h2>CodeFaiz School</h2><div class="muted">RESULT CARD</div></div>
        <div class="kv">
          <div><span>Student</span><strong>${esc(s.name)}</strong></div>
          <div><span>Roll No</span><strong>${esc(s.rollNo)}</strong></div>
          <div><span>Class</span><strong>${esc(classLabel(s.classId))}</strong></div>
          <div><span>Parent</span><strong>${esc(s.parentName)}</strong></div>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Subject</th><th>Exam</th><th class="num">Total</th><th class="num">Pass</th><th class="num">Obtained</th><th class="num">%</th><th>Grade</th><th>Result</th></tr></thead>
          <tbody>${lines || `<tr><td colspan="8" class="empty">No marks yet.</td></tr>`}
          <tr class="total-row"><td colspan="2">TOTAL</td><td class="num">${out}</td><td></td><td class="num">${got}</td><td class="num">${overall}%</td><td>${gradeFor(overall)}</td>
          <td>${results.length ? (failed ? `${failed} failed` : "Passed") : "-"}</td></tr>
          </tbody></table></div>
        <p class="muted" style="margin-top:14px">Overall % = total obtained / total marks x 100. Grade scale: A+ 90+, A 80+, B 70+, C 60+, D 50+, F below 50.</p>
      </div>`;
  }

  // Fee challan printable page
  function challanPage(container, feeId) {
    const f = DB.read("fees").find(x => x.id === feeId);
    if (!f) { container.innerHTML = `<p class="empty">Challan not found.</p>`; return; }
    const s = DB.read("students").find(x => x.id === f.studentId);
    const balance = Number(f.amount) - Number(f.paid);
    container.innerHTML = `
      <div class="no-print" style="margin-bottom:14px;display:flex;gap:8px"><button class="btn btn-primary" onclick="window.print()">🖨 Print challan</button>
      <a class="btn btn-light" href="#fees">Back</a></div>
      <div class="paper">
        <div class="paper-head"><h2>CodeFaiz School</h2><div class="muted">FEE CHALLAN</div></div>
        <div class="kv">
          <div><span>Challan No</span><strong>${esc(f.challanNo)}</strong></div>
          <div><span>Due Date</span><strong>${esc(f.dueDate)}</strong></div>
          <div><span>Student</span><strong>${esc(s ? s.name : "-")}</strong></div>
          <div><span>Roll No</span><strong>${esc(s ? s.rollNo : "-")}</strong></div>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Description</th><th class="num">Amount</th></tr></thead>
          <tbody>
            <tr><td>${esc(f.title)}</td><td class="num">${money(f.amount)}</td></tr>
            <tr><td>Paid so far</td><td class="num">${money(f.paid)}</td></tr>
            <tr class="total-row"><td>Balance payable</td><td class="num">${money(balance)}</td></tr>
          </tbody></table></div>
        <p class="muted" style="margin-top:14px">Status: ${balance <= 0 ? "PAID" : Number(f.paid) > 0 ? "PARTIALLY PAID" : "UNPAID"}</p>
      </div>`;
  }

  // =========================================================
  // Public API used by app.js
  // =========================================================
  return {
    dashboardAdmin, dashboardTeacher, dashboardStudent, dashboardParent,
    studentsPage, classesPage, attendancePage, feesPage, examsPage,
    marksPage, resultsPage, resultCard, challanPage, money
  };
})();