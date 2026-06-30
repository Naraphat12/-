// script.js
// แอปปฏิทินวางแผนชีวิต — vanilla JS ล้วน ไม่มี build step
// ข้อมูลทั้งหมดเก็บผ่าน /api/tasks ซึ่งไปอ่าน/เขียนไฟล์ data/tasks.json ใน GitHub repo

const THAI_MONTHS = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];

const PRIORITY_LABEL = { HIGH: "สูง", MEDIUM: "กลาง", LOW: "ต่ำ" };
const PRIORITY_CLASS = { HIGH: "priority-high", MEDIUM: "priority-medium", LOW: "priority-low" };
const CATEGORY_LABEL = { WORK: "การงาน", HEALTH: "สุขภาพ", SELF_GROWTH: "พัฒนาตัวเอง", FINANCE: "การเงิน" };
const CATEGORY_ICON = { WORK: "💼", HEALTH: "🌿", SELF_GROWTH: "📖", FINANCE: "💰" };

// ----- State -----
let tasks = [];
let currentDate = new Date();
let selectedDate = new Date();
let modalMode = null; // "add" | "edit"
let editingTaskId = null;
let deleteConfirmArmed = false;
let formState = { priority: "MEDIUM", category: "WORK" };

// ----- Helpers -----
function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function isToday(date) { return isSameDay(date, new Date()); }
function uid() { return `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`; }

function getMonthMatrix(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const startDay = firstOfMonth.getDay(); // 0=Sun
  const diffToMonday = startDay === 0 ? -6 : 1 - startDay;
  const start = new Date(firstOfMonth);
  start.setDate(start.getDate() + diffToMonday);

  const weeks = [];
  let cursor = new Date(start);
  for (let w = 0; w < 6; w++) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
    if (cursor.getMonth() !== month && week[6].getMonth() !== month && w >= 3) break;
  }
  return weeks;
}

function tasksByDateKey() {
  const map = new Map();
  for (const t of tasks) {
    const key = t.dueDate;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(t);
  }
  return map;
}

// ----- API -----
async function loadTasks() {
  showStatus("กำลังโหลดข้อมูล...", "info");
  try {
    const res = await fetch("/api/tasks");
    if (!res.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ");
    const data = await res.json();
    tasks = data.tasks || [];
    hideStatus();
  } catch (err) {
    console.error(err);
    showStatus("โหลดข้อมูลไม่สำเร็จ — ตรวจสอบว่าตั้งค่า Environment Variables ใน Vercel ครบหรือยัง (ดู README.md)");
  }
  renderAll();
}

async function saveTasks() {
  try {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tasks),
    });
    if (!res.ok) throw new Error("บันทึกไม่สำเร็จ");
    hideStatus();
    return true;
  } catch (err) {
    console.error(err);
    showStatus("บันทึกข้อมูลไม่สำเร็จ ลองอีกครั้ง");
    return false;
  }
}

function showStatus(message, type) {
  const el = document.getElementById("status-banner");
  el.textContent = message;
  el.className = "status-banner" + (type === "info" ? " info" : "");
  el.classList.remove("hidden");
}
function hideStatus() {
  document.getElementById("status-banner").classList.add("hidden");
}

// ----- Render: Header -----
function renderHeader() {
  document.getElementById("month-title").textContent =
    `${THAI_MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear() + 543}`;
}

// ----- Render: Calendar grid -----
function renderCalendar() {
  const grid = document.getElementById("calendar-grid");
  grid.innerHTML = "";
  const weeks = getMonthMatrix(currentDate.getFullYear(), currentDate.getMonth());
  const byDate = tasksByDateKey();

  weeks.forEach((week) => {
    week.forEach((date) => {
      const key = toDateKey(date);
      const dayTasks = byDate.get(key) || [];
      const isCurrentMonth = date.getMonth() === currentDate.getMonth();
      const completed = dayTasks.filter((t) => t.status === "COMPLETED").length;

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "day-cell" + (isCurrentMonth ? "" : " other-month") + (isSameDay(date, selectedDate) ? " selected" : "");

      const top = document.createElement("div");
      top.className = "day-cell-top";

      const num = document.createElement("span");
      num.className = "day-number" + (isToday(date) ? " today" : "");
      num.textContent = date.getDate();
      top.appendChild(num);

      if (dayTasks.length > 0) {
        const count = document.createElement("span");
        count.className = "day-count";
        count.textContent = `${completed}/${dayTasks.length}`;
        top.appendChild(count);
      }
      cell.appendChild(top);

      const chips = document.createElement("div");
      chips.className = "day-chips";
      dayTasks.slice(0, 3).forEach((t) => {
        const chip = document.createElement("span");
        chip.className = "task-chip" + (t.status === "COMPLETED" ? " completed" : "");
        const dot = document.createElement("span");
        dot.className = "dot " + PRIORITY_CLASS[t.priority];
        chip.appendChild(dot);
        chip.appendChild(document.createTextNode(t.title));
        chips.appendChild(chip);
      });
      if (dayTasks.length > 3) {
        const overflow = document.createElement("span");
        overflow.className = "overflow-label";
        overflow.textContent = `+${dayTasks.length - 3} เพิ่มเติม`;
        chips.appendChild(overflow);
      }
      cell.appendChild(chips);

      cell.addEventListener("click", () => {
        selectedDate = new Date(date);
        renderAll();
      });

      grid.appendChild(cell);
    });
  });
}

// ----- Render: Day panel -----
function renderDayPanel() {
  const byDate = tasksByDateKey();
  const key = toDateKey(selectedDate);
  const dayTasks = byDate.get(key) || [];
  const completed = dayTasks.filter((t) => t.status === "COMPLETED").length;
  const percentage = dayTasks.length > 0 ? Math.round((completed / dayTasks.length) * 100) : 0;

  document.getElementById("selected-date-title").textContent =
    `${selectedDate.getDate()} ${THAI_MONTHS[selectedDate.getMonth()]} ${selectedDate.getFullYear() + 543}`;

  document.getElementById("day-progress-ring").innerHTML = renderProgressRingSVG(percentage, dayTasks.length);

  const list = document.getElementById("day-task-list");
  list.innerHTML = "";

  if (dayTasks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "ยังไม่มีแผนงานวันนี้";
    list.appendChild(empty);
    return;
  }

  dayTasks.forEach((t) => {
    const row = document.createElement("div");
    row.className = "day-task-row";

    const checkbox = document.createElement("button");
    checkbox.type = "button";
    checkbox.className = "checkbox-btn" + (t.status === "COMPLETED" ? " checked" : "");
    checkbox.innerHTML = t.status === "COMPLETED" ? "✓" : "";
    checkbox.addEventListener("click", () => toggleStatus(t.id));
    row.appendChild(checkbox);

    const info = document.createElement("button");
    info.type = "button";
    info.className = "day-task-info";
    info.innerHTML = `
      <p class="day-task-title${t.status === "COMPLETED" ? " completed" : ""}">${escapeHtml(t.title)}</p>
      <div class="day-task-meta">
        <span class="dot ${PRIORITY_CLASS[t.priority]}" style="display:inline-block;width:6px;height:6px;border-radius:50%;"></span>
        <span>ความสำคัญ${PRIORITY_LABEL[t.priority]}</span>
        <span>·</span>
        <span>${CATEGORY_ICON[t.category]} ${CATEGORY_LABEL[t.category]}</span>
      </div>
    `;
    info.addEventListener("click", () => openModal("edit", t));
    row.appendChild(info);

    list.appendChild(row);
  });
}

function renderProgressRingSVG(percentage, total) {
  if (total === 0) return "";
  const size = 40, stroke = 4, radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  const color = percentage >= 100 ? "#4F7A63" : percentage > 0 ? "#C9952F" : "#D9D2C2";
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${radius}" fill="none" stroke="#D9D2C2" stroke-width="${stroke}" opacity="0.5" />
      <circle cx="${size/2}" cy="${size/2}" r="${radius}" fill="none" stroke="${color}" stroke-width="${stroke}"
        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="round"
        transform="rotate(-90 ${size/2} ${size/2})" />
    </svg>
  `;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderAll() {
  renderHeader();
  renderCalendar();
  renderDayPanel();
}

// ----- Task actions -----
async function toggleStatus(taskId) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;
  const prevStatus = task.status;
  task.status = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";
  task.completedAt = task.status === "COMPLETED" ? new Date().toISOString() : null;
  renderAll(); // optimistic update

  const ok = await saveTasks();
  if (!ok) {
    task.status = prevStatus; // rollback
    renderAll();
  }
}

async function deleteTask(taskId) {
  const prevTasks = [...tasks];
  tasks = tasks.filter((t) => t.id !== taskId);
  const ok = await saveTasks();
  if (!ok) {
    tasks = prevTasks;
  } else {
    renderAll();
  }
  return ok;
}

// ----- Modal -----
function buildSegmentedGroup(containerId, options, selectedValue, onSelect) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "segment-option" + (opt.value === selectedValue ? " active" : "");
    btn.dataset.value = opt.value;
    if (opt.dotClass) {
      const dot = document.createElement("span");
      dot.className = "dot " + opt.dotClass;
      btn.appendChild(dot);
    }
    if (opt.icon) btn.appendChild(document.createTextNode(opt.icon + " "));
    btn.appendChild(document.createTextNode(opt.label));
    btn.addEventListener("click", () => onSelect(opt.value));
    container.appendChild(btn);
  });
}

function rebuildPriorityGroup() {
  buildSegmentedGroup("priority-group", [
    { value: "HIGH", label: PRIORITY_LABEL.HIGH, dotClass: "priority-high" },
    { value: "MEDIUM", label: PRIORITY_LABEL.MEDIUM, dotClass: "priority-medium" },
    { value: "LOW", label: PRIORITY_LABEL.LOW, dotClass: "priority-low" },
  ], formState.priority, (value) => {
    formState.priority = value;
    rebuildPriorityGroup();
  });
}

function rebuildCategoryGroup() {
  buildSegmentedGroup("category-group", [
    { value: "WORK", label: CATEGORY_LABEL.WORK, icon: CATEGORY_ICON.WORK },
    { value: "HEALTH", label: CATEGORY_LABEL.HEALTH, icon: CATEGORY_ICON.HEALTH },
    { value: "SELF_GROWTH", label: CATEGORY_LABEL.SELF_GROWTH, icon: CATEGORY_ICON.SELF_GROWTH },
    { value: "FINANCE", label: CATEGORY_LABEL.FINANCE, icon: CATEGORY_ICON.FINANCE },
  ], formState.category, (value) => {
    formState.category = value;
    rebuildCategoryGroup();
  });
}

function openModal(mode, task) {
  modalMode = mode;
  editingTaskId = task ? task.id : null;
  deleteConfirmArmed = false;

  document.getElementById("modal-title").textContent = mode === "edit" ? "แก้ไขแผนงาน" : "เพิ่มแผนงานใหม่";
  document.getElementById("title-error").classList.add("hidden");
  document.getElementById("delete-btn").classList.toggle("hidden", mode !== "edit");
  document.getElementById("delete-btn").classList.remove("confirm");
  document.getElementById("delete-btn").textContent = "ลบแผนงาน";

  if (mode === "edit" && task) {
    document.getElementById("field-title").value = task.title;
    document.getElementById("field-description").value = task.description || "";
    document.getElementById("field-date").value = task.dueDate;
    formState = { priority: task.priority, category: task.category };
  } else {
    document.getElementById("field-title").value = "";
    document.getElementById("field-description").value = "";
    document.getElementById("field-date").value = toDateKey(selectedDate);
    formState = { priority: "MEDIUM", category: "WORK" };
  }

  rebuildPriorityGroup();
  rebuildCategoryGroup();

  document.getElementById("modal-overlay").classList.remove("hidden");
  document.getElementById("field-title").focus();
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
  modalMode = null;
  editingTaskId = null;
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const title = document.getElementById("field-title").value.trim();
  const description = document.getElementById("field-description").value.trim();
  const dueDate = document.getElementById("field-date").value;

  if (!title) {
    const err = document.getElementById("title-error");
    err.textContent = "กรุณากรอกชื่อหัวข้อ";
    err.classList.remove("hidden");
    return;
  }

  const saveBtn = document.getElementById("save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "กำลังบันทึก...";

  if (modalMode === "edit" && editingTaskId) {
    const task = tasks.find((t) => t.id === editingTaskId);
    if (task) {
      task.title = title;
      task.description = description;
      task.dueDate = dueDate;
      task.priority = formState.priority;
      task.category = formState.category;
    }
  } else {
    tasks.push({
      id: uid(),
      title,
      description,
      dueDate,
      priority: formState.priority,
      category: formState.category,
      status: "PENDING",
      completedAt: null,
    });
  }

  const ok = await saveTasks();
  saveBtn.disabled = false;
  saveBtn.textContent = "บันทึก";

  if (ok) {
    selectedDate = new Date(dueDate + "T00:00:00");
    currentDate = new Date(selectedDate);
    closeModal();
    renderAll();
  }
}

async function handleDeleteClick() {
  if (!editingTaskId) return;
  if (!deleteConfirmArmed) {
    deleteConfirmArmed = true;
    const btn = document.getElementById("delete-btn");
    btn.textContent = "ยืนยันลบ?";
    btn.classList.add("confirm");
    return;
  }
  const btn = document.getElementById("delete-btn");
  btn.textContent = "กำลังลบ...";
  const ok = await deleteTask(editingTaskId);
  if (ok) closeModal();
}

// ----- Event bindings -----
document.getElementById("prev-btn").addEventListener("click", () => {
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
  renderAll();
});
document.getElementById("next-btn").addEventListener("click", () => {
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
  renderAll();
});
document.getElementById("today-btn").addEventListener("click", () => {
  currentDate = new Date();
  selectedDate = new Date();
  renderAll();
});
document.getElementById("add-task-btn").addEventListener("click", () => openModal("add", null));
document.getElementById("day-add-btn").addEventListener("click", () => openModal("add", null));
document.getElementById("modal-close-btn").addEventListener("click", closeModal);
document.getElementById("cancel-btn").addEventListener("click", closeModal);
document.getElementById("modal-overlay").addEventListener("click", (e) => {
  if (e.target.id === "modal-overlay") closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});
document.getElementById("task-form").addEventListener("submit", handleFormSubmit);
document.getElementById("delete-btn").addEventListener("click", handleDeleteClick);

// ----- Init -----
loadTasks();
