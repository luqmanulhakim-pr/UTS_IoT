#include <DHT.h>

#define DHTPIN 32
#define GREEN_LED_PIN 17
#define YELLOW_LED_PIN 16
#define RED_LED_PIN 4
#define RELAY_PIN 27
#define BUZZER_PIN 18

#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  
  dht.begin();

  pinMode(GREEN_LED_PIN, OUTPUT);
  pinMode(YELLOW_LED_PIN, OUTPUT);
  pinMode(RED_LED_PIN, OUTPUT);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

}

void loop() {
  delay(2000);

  float t = dht.readTemperature();

  if (isnan(t)) {
    Serial.println("Gagal membaca dari sensor DHT!");
    return;
  }

  Serial.print("Suhu: ");
  Serial.print(t);
  Serial.println(" *C");

  digitalWrite(GREEN_LED_PIN, LOW);
  digitalWrite(YELLOW_LED_PIN, LOW);
  digitalWrite(RED_LED_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);

  if (t > 35) {
    Serial.println("Status: PANAS! ");
    digitalWrite(RED_LED_PIN, HIGH);
    digitalWrite(BUZZER_PIN, HIGH);
  } 
  else if (t >= 30) {
    Serial.println("Status: HANGAT");
    digitalWrite(YELLOW_LED_PIN, HIGH);
  } 
  else {
    Serial.println("Status: DINGIN.");
    digitalWrite(GREEN_LED_PIN, HIGH);
  }

  if (t > 30) {
    Serial.println("Status: Pompa ON");
    digitalWrite(RELAY_PIN, HIGH);
  } else {
    Serial.println("Status: Pompa OFF");
    digitalWrite(RELAY_PIN, LOW);
  }
}