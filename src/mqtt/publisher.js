/** @param {import('mqtt').MqttClient} client */
export function createPublisher(client) {
  /** @param {string} topic @param {string} message @param {boolean} [retain] @returns {Promise<void>} */
  return (topic, message, retain = true) =>
    new Promise((resolve, reject) => {
      const deadline = setTimeout(() => {
        client.stream.destroy(
          new Error("MQTT publish acknowledgement timed out"),
        );
        reject(new Error("MQTT publish acknowledgement timed out"));
      }, 15000);
      client.publish(topic, message, { qos: 1, retain }, (error) => {
        clearTimeout(deadline);
        if (error) reject(error);
        else resolve();
      });
    });
}
