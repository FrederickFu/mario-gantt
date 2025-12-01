const socket = io();

// 全局状态
let myChar = 'mario';
let myName = 'Player 1';

// URL hash 作为房间 ID，例如 #design_team
let roomId = window.location.hash
  ? window.location.hash.substring(1)
  : 'world-1';
document.getElementById('room-display').innerText = roomId.toUpperCase();

// 初始化时间轴头：从今天开始的 14 天
const header = document.getElementById('timeline-header');
header.innerHTML = '<div class="day-header">QUEST NAME</div>';

const today = new Date();
for (let i = 0; i < 14; i++) {
  const d = new Date(today);
  d.setDate(today.getDate() + i);

  const day = document.createElement('div');
  day.className = 'day-header';

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const date = String(d.getDate()).padStart(2, '0');

  // 例如：2025-12-01
  day.innerText = `${year}-${month}-${date}`;
  header.appendChild(day);
}


// 选择角色
function selectChar(char, buttonEl) {
  myChar = char;
  document
    .querySelectorAll('.char-list button')
    .forEach((b) => b.classList.remove('is-disabled'));
  if (buttonEl) {
    buttonEl.classList.add('is-disabled');
  }
}

// 开始游戏 / 加入房间
function startGame() {
  const inputName = document.getElementById('username').value.trim();
  if (inputName) myName = inputName;

  document.getElementById('char-select-modal').style.display = 'none';

  socket.emit('join', {
    room: roomId,
    user: { name: myName, char: myChar },
  });
}

// 渲染单个任务
function renderTask(task) {
  // 任务行
  let row = document.getElementById(`task-${task.id}`);
  if (!row) {
    row = document.createElement('div');
    row.className = 'task-row';
    row.id = `task-${task.id}`;
    document.getElementById('task-list').appendChild(row);
  }

  // 清空重绘
  row.innerHTML = '';

  // 任务名称列
  const nameDiv = document.createElement('div');
  nameDiv.className = 'task-name';
  nameDiv.innerText = task.name;

  // 双击改名
  nameDiv.ondblclick = () => {
    const newName = prompt('Rename Quest:', task.name);
    if (newName) {
      task.name = newName;
      socket.emit('updateTask', task);
    }
  };

  // 右键删除
  nameDiv.oncontextmenu = (e) => {
    e.preventDefault();
    if (confirm('Game Over for this task? (Delete)')) {
      socket.emit('deleteTask', task.id);
    }
  };

  row.appendChild(nameDiv);

  // 甘特条
  const bar = document.createElement('div');
  bar.className = `task-bar owner-${task.owner}`;
  // CSS Grid 列，从第2列开始（第1列是名字）
  bar.style.gridColumnStart = task.start + 2;
  bar.style.gridColumnEnd = task.start + 2 + task.duration;

  bar.innerHTML = `<i class="nes-icon is-small ${
    task.owner === 'toad' ? 'coin' : 'heart'
  }"></i>`;
  // 双击任务条修改持续时间（天数）
  bar.ondblclick = () => {
    const current = task.duration || 1;
    const input = prompt('持续天数（1-14）:', current);
    if (!input) return;
    const value = parseInt(input, 10);
    if (Number.isNaN(value) || value < 1 || value > 14) {
      alert('请输入 1 到 14 之间的整数');
      return;
    }
    task.duration = value;
    socket.emit('updateTask', task);
  };
  bar.draggable = true;

  bar.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', JSON.stringify(task));
    e.target.classList.add('dragging');
  });

  bar.addEventListener('dragend', (e) => {
    e.target.classList.remove('dragging');
  });

  row.appendChild(bar);
}

// 任务区域拖拽放置逻辑
const taskListEl = document.getElementById('task-list');

taskListEl.addEventListener('dragover', (e) => {
  e.preventDefault();
});

taskListEl.addEventListener('drop', (e) => {
  e.preventDefault();

  const rect = taskListEl.getBoundingClientRect();
  const x = e.clientX - rect.left - 150; // 减去名字列宽度 150px
  let dayIndex = Math.floor(x / 60);

  if (dayIndex < 0) dayIndex = 0;
  if (dayIndex > 13) dayIndex = 13;

  try {
    const taskData = JSON.parse(e.dataTransfer.getData('text/plain'));
    taskData.start = dayIndex;
    socket.emit('updateTask', taskData);
  } catch (err) {
    console.error(err);
  }
});

// 新建任务
function addNewTask() {
  const id = Date.now();
  const newTask = {
    id: id,
    name: 'New Adventure',
    start: 0,
    duration: 2,
    owner: myChar,
  };
  socket.emit('updateTask', newTask);
}

// Socket 事件监听
socket.on('init', (roomData) => {
  document.getElementById('task-list').innerHTML = '';
  roomData.tasks.forEach(renderTask);
  updateUserCount(roomData.users);
});

socket.on('taskUpdated', (task) => {
  renderTask(task);
});

socket.on('taskDeleted', (taskId) => {
  const el = document.getElementById(`task-${taskId}`);
  if (el) el.remove();
});

socket.on('userJoined', (users) => {
  updateUserCount(users);
});

function updateUserCount(users) {
  document.querySelector('#online-users span').innerText = `PLAYERS: ${
    users.length
  }`;
}
