/* ============================================================
   app.js - The router and role-based menus.
   Hash routes (#dashboard, #students ...) switch screens.
   Each role only sees its own menu items and screens.
   ============================================================ */

(() => {
  // ---- Menus per role (ONLY their own screens) ----
  const MENUS = {
    admin: [
      { group: "Overview", items: [["dashboard", "Dashboard"]] },
      { group: "Academics", items: [["students", "Admissions"], ["classes", "Classes"], ["attendance", "Attendance"], ["exams", "Exams"], ["results", "Results"]] },
      { group: "Finance", items: [["fees", "Fees & Challans"]] }
    ],
    teacher: [
      { group: "Overview", items: [["dashboard", "Dashboard"]] },
      { group: "My Class", items: [["students", "Students"], ["attendance", "Attendance"], ["exams", "Exams & Marks"], ["results", "Results"]] }
    ],
    student: [
      { group: "Overview", items: [["dashboard", "Dashboard"]] },
      { group: "My Academics", items: [["attendance", "My Attendance"], ["exams", "My Exams"], ["results", "My Result Card"]] },
      { group: "My Fees", items: [["fees", "My Fees & Challans"]] }
    ],
    parent: [
      { group: "Overview", items: [["dashboard", "Dashboard"]] },
      { group: "My Child", items: [["attendance", "Attendance"], ["results", "Result Card"]] },
      { group: "Fees", items: [["fees", "Fees & Challans"]] }
    ]
  };

  const TITLES = {
    dashboard: "Dashboard", students: "Admissions", classes: "Classes",
    attendance: "Attendance", fees: "Fees & Challans", exams: "Exams",
    results: "Results"
  };

  const $ = id => document.getElementById(id);
  let session = null;

  // ---------- Login flow ----------
  function showLogin() {
    $("app").classList.add("hidden");
    $("login-screen").classList.remove("hidden");
    $("login-username").value = "";
    $("login-password").value = "";
    $("login-error").textContent = "";
    initThree();
  }

  function showApp() {
    $("login-screen").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("user-info").innerHTML = `<strong>${UI.esc(session.name)}</strong>${session.role.toUpperCase()} · ${UI.esc(session.username)}`;
    $("today").textContent = new Date().toDateString();
    buildNav();
    route();
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const result = await Auth.login($("login-username").value, $("login-password").value);
    if (!result.ok) { $("login-error").textContent = result.message; return; }
    session = result.session;
    location.hash = "#dashboard";
    showApp();
  });

  $("logout-btn").addEventListener("click", () => {
    Auth.logout();
    session = null;
    location.hash = "";
    showLogin();
  });

  // ---------- Navigation ----------
  function buildNav() {
    const menu = MENUS[session.role];
    $("nav").innerHTML = menu.map(g => `
      <div class="nav-group">${g.group}</div>
      ${g.items.map(([key, label]) => `<a data-route="${key}" href="#${key}">${label}</a>`).join("")}
    `).join("");
  }

  function allowed(route) {
    return MENUS[session.role].some(g => g.items.some(([k]) => k === route));
  }

  // The router: reads the URL hash and draws the right screen
  function route() {
    if (!session) return;
    const hash = location.hash.replace("#", "") || "dashboard";
    const [name, param] = hash.split("/");
    const content = $("content");

    // Special printable routes
    if (name === "marks" && session.role !== "student" && session.role !== "parent") {
      setActive("exams"); setTitle("Enter Marks");
      Pages.marksPage(content, +param); return;
    }
    if (name === "card") {
      setActive("results"); setTitle("Result Card");
      // Students and parents can only see their own card
      const target = (session.role === "student" || session.role === "parent") ? session.studentId : +param;
      Pages.resultCard(content, target); return;
    }
    if (name === "challan") {
      setActive("fees"); setTitle("Fee Challan");
      const fee = DB.read("fees").find(f => f.id === +param);
      if (session.role === "student" || session.role === "parent") {
        if (!fee || fee.studentId !== session.studentId) return denied();
      }
      Pages.challanPage(content, +param); return;
    }

    if (!allowed(name)) return denied();
    setActive(name);
    setTitle(TITLES[name] || "Dashboard");

    const own = (session.role === "student" || session.role === "parent") ? session.studentId : null;
    const readOnly = session.role === "student" || session.role === "parent";

    switch (name) {
      case "dashboard":
        content.innerHTML = session.role === "admin" ? Pages.dashboardAdmin()
          : session.role === "teacher" ? Pages.dashboardTeacher(session)
          : session.role === "student" ? Pages.dashboardStudent(session)
          : Pages.dashboardParent(session);
        break;
      case "students":
        Pages.studentsPage(content, { readOnly: session.role !== "admin" && session.role !== "teacher" ? true : false });
        break;
      case "classes":
        Pages.classesPage(content); break;
      case "attendance":
        Pages.attendancePage(content, { readOnly, studentId: own }); break;
      case "fees":
        Pages.feesPage(content, { readOnly, studentId: own }); break;
      case "exams":
        Pages.examsPage(content, { readOnly: session.role === "student" || session.role === "parent" }); break;
      case "results":
        if (session.role === "student" || session.role === "parent") {
          Pages.resultCard(content, own);
        } else {
          Pages.resultsPage(content, {});
        }
        break;
    }
  }

  function denied() {
    setTitle("Access denied");
    $("content").innerHTML = `<div class="card"><h3>Access denied</h3><p class="muted">Your role cannot open this screen.</p></div>`;
  }

  function setActive(name) {
    document.querySelectorAll(".nav a").forEach(a => a.classList.toggle("active", a.dataset.route === name));
  }
  function setTitle(t) { $("page-title").textContent = t; }

  window.addEventListener("hashchange", route);

  // ---------- Mobile menu ----------
  $("menu-toggle").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
    $("overlay").classList.toggle("show");
  });
  $("overlay").addEventListener("click", () => {
    $("sidebar").classList.remove("open");
    $("overlay").classList.remove("show");
  });
  $("nav").addEventListener("click", () => {
    $("sidebar").classList.remove("open");
    $("overlay").classList.remove("show");
  });

  // ---------- Three.js decorative background on login ----------
  let threeStarted = false;
  function initThree() {
    if (threeStarted || typeof THREE === "undefined") return;
    threeStarted = true;
    const host = $("three-bg");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
    camera.position.z = 14;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    host.appendChild(renderer.domElement);

    // A ring of floating "book" cubes
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.9, 1.2, 0.2);
    const colors = [0x2563eb, 0x38bdf8, 0x16a34a, 0xd97706, 0x9333ea];
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      const a = (i / 26) * Math.PI * 2;
      mesh.position.set(Math.cos(a) * 6, Math.sin(a * 2) * 1.5, Math.sin(a) * 3);
      mesh.rotation.set(a, a, 0);
      group.add(mesh);
    }
    scene.add(group);
    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const light = new THREE.DirectionalLight(0xffffff, 0.9);
    light.position.set(5, 5, 5);
    scene.add(light);

    function animate() {
      if ($("login-screen").classList.contains("hidden")) return;
      group.rotation.y += 0.003;
      group.rotation.x = Math.sin(Date.now() * 0.0004) * 0.1;
      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    }
    animate();

    addEventListener("resize", () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });
  }

  // ---------- Boot ----------
  (async function boot() {
    await seedIfEmpty();
    session = Auth.current();
    if (session) showApp(); else showLogin();
  })();
})();