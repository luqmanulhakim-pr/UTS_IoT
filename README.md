# Dokumentasi API Sensor dan Relay

Dokumentasi ini menjelaskan tentang API yang tersedia untuk mengakses data sensor dan mengontrol relay pada perangkat IoT yang menggunakan ESP32, serta terhubung dengan MQTT dan MySQL.

## 📡 API Endpoints

- `GET /api/sensor/latest` - Data sensor terbaru
- `GET /api/sensor/stats` - Statistik harian (avg, max, min)
- `GET /api/sensor/soal` - **Format JSON sesuai soal UTS** ⭐
- `GET /api/sensor/history` - History data sensor
- `GET /api/sensor/today` - Data hari ini untuk chart
- `POST /api/relay/control` - Kontrol relay ON/OFF
- `GET /api/sensor/stream` - Real-time streaming (SSE)

## 📋 Format JSON Endpoint `/api/sensor/soal`

Endpoint ini menghasilkan format JSON sesuai dengan soal UTS:

```json
{
  "suhumax": 36,
  "suhumin": 21,
  "suhurata": 28.35,
  "nilai_suhu_max_humid_max": [
    {
      "idx": 101,
      "suhun": 36,
      "humid": 36,
      "kecerahan": 25,
      "timestamp": "2010-09-18 07:23:48"
    }
  ],
  "month_year_max": [
    {
      "month_year": "9-2010"
    }
  ]
}
```

### Cara Akses:

```bash
# Browser
http://localhost:3000/api/sensor/soal

# cURL
curl http://localhost:3000/api/sensor/soal

# Postman / Thunder Client
GET http://localhost:3000/api/sensor/soal
```
