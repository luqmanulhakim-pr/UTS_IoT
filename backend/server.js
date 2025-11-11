require("dotenv").config();
const express = require("express");
const mysql = require("mysql2/promise");
const mqtt = require("mqtt");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
// Update path untuk serve static files dari parent directory
app.use(express.static(path.join(__dirname, "../public")));

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Test database connection
async function testDatabaseConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("✅ MySQL Database connected successfully");
    connection.release();
  } catch (error) {
    console.error("❌ MySQL connection error:", error.message);
  }
}

// MQTT Client Setup
const mqttClient = mqtt.connect(
  `mqtt://${process.env.MQTT_BROKER}:${process.env.MQTT_PORT}`
);

let latestSensorData = null;
const sseClients = []; // Array untuk menyimpan SSE clients

mqttClient.on("connect", () => {
  console.log("✅ Connected to MQTT Broker");
  mqttClient.subscribe(process.env.MQTT_TOPIC_SENSOR, (err) => {
    if (!err) {
      console.log(`📡 Subscribed to topic: ${process.env.MQTT_TOPIC_SENSOR}`);
    }
  });
});

mqttClient.on("message", async (topic, message) => {
  try {
    const data = JSON.parse(message.toString());
    console.log("📥 Received sensor data:", data);

    latestSensorData = {
      ...data,
      timestamp: new Date(),
    };

    // Simpan ke database
    await saveSensorData(data);

    // Kirim ke semua SSE clients
    broadcastToSSEClients(latestSensorData);
  } catch (error) {
    console.error("Error processing MQTT message:", error);
  }
});

mqttClient.on("error", (error) => {
  console.error("❌ MQTT Error:", error);
});

// Function untuk menyimpan data sensor ke database
async function saveSensorData(data) {
  try {
    const query = `
            INSERT INTO sensor_data (temperature, humidity, ldr, relay)
            VALUES (?, ?, ?, ?)
        `;
    await pool.execute(query, [
      data.temperature,
      data.humidity,
      data.ldr,
      data.relay,
    ]);
    console.log("💾 Data saved to database");
  } catch (error) {
    console.error("Error saving to database:", error);
  }
}

// Function untuk broadcast ke semua SSE clients
function broadcastToSSEClients(data) {
  sseClients.forEach((client) => {
    client.write(`data: ${JSON.stringify(data)}\n\n`);
  });
}

// ============== API ENDPOINTS ==============

// 1. GET Latest Sensor Data
app.get("/api/sensor/latest", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM sensor_data ORDER BY timestamp DESC LIMIT 1"
    );

    if (rows.length > 0) {
      res.json({
        success: true,
        data: rows[0],
      });
    } else {
      res.json({
        success: false,
        message: "No data available",
        data: latestSensorData,
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 2. GET Sensor Statistics
app.get("/api/sensor/stats", async (req, res) => {
  try {
    // Get statistik umum
    const [stats] = await pool.execute(`
      SELECT 
        ROUND(AVG(temperature), 2) as avg_temperature,
        ROUND(MAX(temperature), 2) as max_temperature,
        ROUND(MIN(temperature), 2) as min_temperature,
        ROUND(AVG(humidity), 2) as avg_humidity,
        ROUND(MAX(humidity), 2) as max_humidity,
        ROUND(MIN(humidity), 2) as min_humidity,
        ROUND(AVG(ldr), 0) as avg_ldr,
        MAX(ldr) as max_ldr,
        MIN(ldr) as min_ldr,
        COUNT(*) as total_records
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
    `);

    // Get timestamp untuk temperature max
    const [tempMax] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND temperature = (SELECT MAX(temperature) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    // Get timestamp untuk temperature min
    const [tempMin] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND temperature = (SELECT MIN(temperature) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    // Get timestamp untuk humidity max
    const [humidMax] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND humidity = (SELECT MAX(humidity) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    // Get timestamp untuk humidity min
    const [humidMin] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND humidity = (SELECT MIN(humidity) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    // Get timestamp untuk LDR max
    const [ldrMax] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND ldr = (SELECT MAX(ldr) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    // Get timestamp untuk LDR min
    const [ldrMin] = await pool.execute(`
      SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
        AND ldr = (SELECT MIN(ldr) FROM sensor_data WHERE DATE(timestamp) = CURDATE())
      ORDER BY timestamp DESC
      LIMIT 1
    `);

    res.json({
      success: true,
      data: {
        ...stats[0],
        max_temperature_time: tempMax[0]?.timestamp || null,
        min_temperature_time: tempMin[0]?.timestamp || null,
        max_humidity_time: humidMax[0]?.timestamp || null,
        min_humidity_time: humidMin[0]?.timestamp || null,
        max_ldr_time: ldrMax[0]?.timestamp || null,
        min_ldr_time: ldrMin[0]?.timestamp || null,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 2b. GET Sensor Data - Format Sesuai Soal UTS
app.get("/api/sensor/soal", async (req, res) => {
  try {
    // 1. Get suhu max, min, dan rata-rata
    const [statsResult] = await pool.execute(`
      SELECT 
        MAX(temperature) as suhumax,
        MIN(temperature) as suhumin,
        ROUND(AVG(temperature), 2) as suhurata
      FROM sensor_data
    `);

    const stats = statsResult[0];

    // 2. Get data dengan nilai suhu max (LIMIT 2 data saja)
    const [maxDataResult] = await pool.execute(`
      SELECT 
        id as idx,
        temperature as suhun,
        humidity as humid,
        ldr as kecerahan,
        DATE_FORMAT(timestamp, '%Y-%m-%d %H:%i:%s') as timestamp
      FROM sensor_data
      WHERE temperature = (SELECT MAX(temperature) FROM sensor_data)
      ORDER BY timestamp ASC
      LIMIT 2
    `);

    // 3. Get month-year dari data dengan suhu max
    const [monthYearResult] = await pool.execute(`
      SELECT month_year
      FROM (
        SELECT DISTINCT
          DATE_FORMAT(timestamp, '%c-%Y') as month_year,
          MIN(timestamp) as first_timestamp
        FROM sensor_data
        WHERE temperature = (SELECT MAX(temperature) FROM sensor_data)
        GROUP BY month_year
      ) as subquery
      ORDER BY first_timestamp ASC
    `);

    // Format response sesuai soal
    const response = {
      suhumax: stats.suhumax,
      suhumin: stats.suhumin,
      suhurata: stats.suhurata,
      nilai_suhu_max_humid_max: maxDataResult,
      month_year_max: monthYearResult,
    };

    res.json(response);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 3. GET Sensor History (with pagination)
app.get("/api/sensor/history", async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    // Fix: gunakan query tanpa binding untuk LIMIT dan OFFSET
    const [rows] = await pool.execute(
      `SELECT * FROM sensor_data 
       ORDER BY timestamp DESC 
       LIMIT ${limit} OFFSET ${offset}`
    );

    const [countResult] = await pool.execute(
      "SELECT COUNT(*) as total FROM sensor_data"
    );

    res.json({
      success: true,
      data: rows,
      pagination: {
        total: countResult[0].total,
        limit: limit,
        offset: offset,
      },
    });
  } catch (error) {
    console.error("Error in /api/sensor/history:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 4. POST Control Relay
app.post("/api/relay/control", (req, res) => {
  try {
    const { state } = req.body; // "ON" or "OFF"

    if (state !== "ON" && state !== "OFF") {
      return res.status(400).json({
        success: false,
        message: 'Invalid relay state. Use "ON" or "OFF"',
      });
    }

    // Publish command ke MQTT
    mqttClient.publish(process.env.MQTT_TOPIC_RELAY, state, (err) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: "Failed to publish MQTT message",
        });
      }

      console.log(`🔌 Relay command sent: ${state}`);
      res.json({
        success: true,
        message: `Relay turned ${state}`,
        state: state,
      });
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 5. SSE (Server-Sent Events) for Real-time Data Streaming
app.get("/api/sensor/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  // Kirim data terbaru saat client connect
  if (latestSensorData) {
    res.write(`data: ${JSON.stringify(latestSensorData)}\n\n`);
  }

  // Tambahkan client ke array
  sseClients.push(res);

  // Hapus client ketika disconnect
  req.on("close", () => {
    const index = sseClients.indexOf(res);
    if (index !== -1) {
      sseClients.splice(index, 1);
    }
    console.log("Client disconnected from SSE");
  });
});

// 6. GET Today's Data for Chart
app.get("/api/sensor/today", async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT 
        id,
        temperature,
        humidity,
        ldr,
        relay,
        DATE_FORMAT(timestamp, '%H:%i:%s') as time,
        timestamp
      FROM sensor_data
      WHERE DATE(timestamp) = CURDATE()
      ORDER BY timestamp ASC
    `);

    res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// Serve index.html for root route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../public", "index.html"));
});

// Start server
app.listen(PORT, async () => {
  await testDatabaseConnection();
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Dashboard: http://localhost:${PORT}`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down gracefully...");
  mqttClient.end();
  await pool.end();
  process.exit(0);
});
