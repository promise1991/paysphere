require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const express = require('express');
const amqp = require('amqplib');
const app = express();
const PORT = process.env.NOTIFICATION_PORT || 3004;
const QUEUE = 'notifications';

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'notification-service' }));
app.listen(PORT, () => console.log(`notification-service listening on ${PORT}`));

async function consume() {
  const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
  const channel = await conn.createChannel();
  await channel.assertQueue(QUEUE, { durable: true });
  console.log(`waiting for messages on queue "${QUEUE}"`);
  channel.consume(QUEUE, (msg) => {
    if (!msg) return;
    try {
      const event = JSON.parse(msg.content.toString());
      console.log(`[notification] ${event.type}: ${event.message}`);
      channel.ack(msg);
    } catch (e) {
      console.error('bad message, dropping:', e.message);
      channel.ack(msg);
    }
  });
}

consume().catch((e) => {
  console.error('RabbitMQ connect failed, retry in 5s:', e.message);
  setTimeout(() => consume().catch(() => process.exit(1)), 5000);
});
