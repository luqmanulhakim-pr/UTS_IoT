#include <WiFi.h>
#include <DHT.h>
 #include <PubSubClient.h>

// WiFi credentials
const char* ssid = "hah";
const char* password = "123456789000";

// MQTT Broker settings - Public Broker
const char* mqtt_server = "test.mosquitto.org";
const int mqtt_port = 1883;
const char* mqtt_topic_subscribe = "uts/relay";  // Topic untuk kontrol relay
const char* mqtt_topic_publish = "uts/sensor";   // Topic untuk publish data sensor

// Pin definitions
#define DHTPIN 4          // Pin untuk DHT sensor (GPIO 4)
#define DHTTYPE DHT22     // DHT 22 (AM2302), bisa diganti DHT1s1
#define LDRPIN 34         // Pin untuk LDR (GPIO 34 - ADC1)
#define RELAYPIN 13        // Pin untuk Relay (GPIO 5)

// Initialize DHT sensor
DHT dht(DHTPIN, DHTTYPE);

// Initialize WiFi and MQTT client
WiFiClient espClient;
PubSubClient client(espClient);

// Threshold values
const float TEMP_THRESHOLD = 30.0;    // Suhu threshold (°C)
const int LDR_THRESHOLD = 2000;       // LDR threshold (0-4095)

// Relay state
bool relayState = false;

void setup() {
  // Inisialisasi Serial Monitor
  Serial.begin(115200);
  delay(1000);
  
  // Inisialisasi DHT sensor
  dht.begin();
  
  // Setup pin LDR sebagai input (analog)
  pinMode(LDRPIN, INPUT);
  
  // Setup pin Relay sebagai output
  pinMode(RELAYPIN, OUTPUT);
  digitalWrite(RELAYPIN, LOW); // Relay OFF di awal
  
  Serial.println("DHT, LDR, dan Relay dengan MQTT");
  
  // Setup WiFi
  setupWiFi();
  
  // Setup MQTT
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(mqttCallback);
}

void setupWiFi() {
  Serial.println();
  Serial.print("Connecting to ");
  Serial.println(ssid);
  
  // Mulai koneksi WiFi
  WiFi.begin(ssid, password);
  
  // Tunggu hingga terhubung
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.println("WiFi connected!");
    Serial.print("IP address: ");
    Serial.println(WiFi.localIP());
    Serial.print("Signal strength (RSSI): ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
  } else {
    Serial.println();
    Serial.println("Failed to connect to WiFi");
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  // Konversi payload ke string
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  
  Serial.print("Message arrived [");
  Serial.print(topic);
  Serial.print("]: ");
  Serial.println(message);
  
  // Kontrol relay berdasarkan pesan MQTT
  if (message == "ON") {
    digitalWrite(RELAYPIN, HIGH);
    relayState = true;
    Serial.println(">>> RELAY: ON (MQTT Command) <<<");
  } else if (message == "OFF") {
    digitalWrite(RELAYPIN, LOW);
    relayState = false;
    Serial.println(">>> RELAY: OFF (MQTT Command) <<<");
  }
}

void reconnectMQTT() {
  // Loop sampai terhubung ke MQTT broker
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection...");
    
    // Buat client ID unik
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    // Coba koneksi
    if (client.connect(clientId.c_str())) {
      Serial.println("connected");
      
      // Subscribe ke topic
      client.subscribe(mqtt_topic_subscribe);
      Serial.print("Subscribed to topic: ");
      Serial.println(mqtt_topic_subscribe);
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" try again in 5 seconds");
      delay(5000);
    }
  }
}

void publishSensorData(float temperature, float humidity, int ldrValue) {
  // Buat JSON string untuk data sensor
  String jsonData = "{";
  jsonData += "\"temperature\":" + String(temperature, 2) + ",";
  jsonData += "\"humidity\":" + String(humidity, 2) + ",";
  jsonData += "\"ldr\":" + String(ldrValue) + ",";
  jsonData += "\"relay\":\"" + String(relayState ? "ON" : "OFF") + "\"";
  jsonData += "}";
  
  // Publish data ke MQTT broker
  if (client.publish(mqtt_topic_publish, jsonData.c_str())) {
    Serial.println("Data published to MQTT:");
    Serial.println(jsonData);
  } else {
    Serial.println("Failed to publish data");
  }
}

void loop() {
  // Cek koneksi WiFi
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected! Reconnecting...");
    setupWiFi();
  }
  
  // Cek koneksi MQTT
  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();
  
  // Baca data dari DHT sensor
  float humidity = dht.readHumidity();
  float temperature = dht.readTemperature(); // Celsius
  
  // Baca data dari LDR
  int ldrValue = analogRead(LDRPIN);
  
  // Cek apakah pembacaan DHT berhasil
  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("Gagal membaca dari DHT sensor!");
  } else {
    // Tampilkan hasil pembacaan
    Serial.println("=== Data Sensor ===");
    Serial.print("Suhu: ");
    Serial.print(temperature);
    Serial.println(" °C");
    
    Serial.print("Kelembaban: ");
    Serial.print(humidity);
    Serial.println(" %");
    
    Serial.print("Nilai LDR: ");
    Serial.print(ldrValue);
    Serial.println(" (0-4095)");
    
    Serial.print("Status Relay: ");
    Serial.println(relayState ? "ON" : "OFF");
    
    // Publish data sensor ke MQTT
    publishSensorData(temperature, humidity, ldrValue);
    
    Serial.println();
  }
  
  // Delay 5 detik sebelum pembacaan berikutnya
  delay(5000);
}
