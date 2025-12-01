const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const http = require('http').createServer(app);
const { Server } = require('socket.io');
const io = new Server(http);

// 静态文件目录：public
app.use(express.static(path.join(__dirname, 'public')));

// 用于存盘的目录
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 内存中存储每个房间的数据：{ roomId: { tasks: [], users: [] } }
const rooms = {};

// 从磁盘加载房间数据
function loadRoom(roomId) {
  const filePath = path.join(DATA_DIR, `room_${roomId}.json`);
  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      rooms[roomId] = parsed;
      return;
    } catch (e) {
      console.error(`Failed to load room ${roomId}:`, e);
    }
  }
  // 如果没有文件或失败，就用一个默认模板
  rooms[roomId] = {
    tasks: [
      { id: 1, name: '打败库巴 (项目上线)', start: 1, duration: 3, owner: 'mario' },
      { id: 2, name: '寻找隐藏砖块 (调研)', start: 0, duration: 2, owner: 'luigi' }
    ],
    users: []
  };
}

// 将房间数据写入磁盘
function saveRoom(roomId) {
  const filePath = path.join(DATA_DIR, `room_${roomId}.json`);
  const data = rooms[roomId];
  if (!data) return;
  fs.writeFile(filePath, JSON.stringify(data, null, 2), (err) => {
    if (err) {
      console.error(`Failed to save room ${roomId}:`, err);
    }
  });
}

io.on('connection', (socket) => {
  let currentRoom = null;
  let currentUser = null;

  // 客户端加入房间
  socket.on('join', ({ room, user }) => {
    currentRoom = room;
    currentUser = user;

    // 初始化房间数据（从磁盘加载或创建默认）
    if (!rooms[room]) {
      loadRoom(room);
    }

    socket.join(room);

    // 用户列表去重添加
    if (!rooms[room].users.find((u) => u.name === user.name)) {
      rooms[room].users.push(user);
      saveRoom(room); // 用户变化也顺手存一下
    }

    // 把当前房间状态发给新加入的客户端
    socket.emit('init', rooms[room]);
    // 通知房间内所有人更新用户列表
    io.to(room).emit('userJoined', rooms[room].users);
  });

  // 更新/新增任务
  socket.on('updateTask', (updatedTask) => {
    if (!currentRoom) return;
    const roomData = rooms[currentRoom];
    if (!roomData) return;

    const tasks = roomData.tasks;
    const index = tasks.findIndex((t) => t.id === updatedTask.id);

    if (index !== -1) {
      tasks[index] = updatedTask;
    } else {
      tasks.push(updatedTask); // 新任务
    }

    saveRoom(currentRoom);

    // 关键：广播给房间里的所有人，包括自己
    io.to(currentRoom).emit('taskUpdated', updatedTask);
  });

  // 删除任务
  socket.on('deleteTask', (taskId) => {
    if (!currentRoom) return;
    const roomData = rooms[currentRoom];
    if (!roomData) return;

    roomData.tasks = roomData.tasks.filter((t) => t.id !== taskId);

    saveRoom(currentRoom);

    // 同样广播给房间里所有人
    io.to(currentRoom).emit('taskDeleted', taskId);
  });

  socket.on('disconnect', () => {
    // 暂时不做复杂的用户清理逻辑
  });
});

const PORT = process.env.PORT || 3000;

http.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});

