const amqp = require('amqplib');
let channel = null;

async function publish(type, message) {
  try {
    if (!channel) {
      const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
      channel = await conn.createChannel();
      await channel.assertQueue('notifications', { durable: true });
    }
    channel.sendToQueue('notifications',
      Buffer.from(JSON.stringify({ type, message, at: new Date().toISOString() })),
      { persistent: true });
  } catch (e) {
    console.error('notification publish failed (money already moved):', e.message);
    channel = null;
  }
}
module.exports = { publish };
