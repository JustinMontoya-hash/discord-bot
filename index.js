require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder
} = require('discord.js');
const { GoogleGenAI, Type } = require('@google/genai');

// Initialize Gemini AI (requires GEMINI_API_KEY in environment variables)
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// ==========================================
// 1. SLASH COMMAND DEFINITIONS
// ==========================================
const commands = [
  // /ping
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check if the NekoSMP bot is online and view latency'),

  // /say
  new SlashCommandBuilder()
    .setName('say')
    .setDescription('Make the NekoSMP bot send a message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option =>
      option
        .setName('message')
        .setDescription('The message for the bot to say')
        .setRequired(true)
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Channel to send the message in (defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  // /ticket info
  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('NekoSMP support ticket commands')
    .addSubcommand(subcommand =>
      subcommand
        .setName('info')
        .setDescription('View information on how to open a support ticket')
    ),

  // /guide player
  new SlashCommandBuilder()
    .setName('guide')
    .setDescription('NekoSMP guides and tutorials')
    .addSubcommand(subcommand =>
      subcommand
        .setName('player')
        .setDescription('View the beginner player guide for joining and playing NekoSMP')
    ),

  // /order (AI Admin Order Command)
  new SlashCommandBuilder()
    .setName('order')
    .setDescription('Give an AI order for the NekoSMP bot to execute automatically')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName('instruction')
        .setDescription('What do you want the bot to do? (e.g., Announce server maintenance)')
        .setRequired(true)
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Which channel should the bot act in? (Defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
].map(cmd => cmd.toJSON());

// ==========================================
// 2. AI TOOLS FOR /order
// ==========================================
const botTools = [
  {
    functionDeclarations: [
      {
        name: 'post_announcement',
        description: 'Write and post a formatted NekoSMP Discord announcement or message.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            message: {
              type: Type.STRING,
              description: 'The full formatted Discord announcement with emojis and bullet points.'
            },
            ping_everyone: {
              type: Type.BOOLEAN,
              description: 'True if it is an important server announcement that should ping @everyone.'
            }
          },
          required: ['message', 'ping_everyone']
        }
      },
      {
        name: 'lock_or_unlock_channel',
        description: 'Lock or unlock the target channel so players can or cannot send messages.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            lock: {
              type: Type.BOOLEAN,
              description: 'True to lock the channel, false to unlock it.'
            },
            reason: {
              type: Type.STRING,
              description: 'Short message explaining why the channel was locked or unlocked.'
            }
          },
          required: ['lock', 'reason']
        }
      }
    ]
  }
];

// ==========================================
// 3. REGISTER SLASH COMMANDS ON STARTUP
// ==========================================
client.once('ready', async () => {
  console.log(`✅ Logged in as ${client.user.tag}!`);

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  try {
    console.log('🔄 Registering slash commands...');
    await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    console.log('✅ Successfully registered /ping, /say, /ticket info, /guide player, and /order!');
  } catch (error) {
    console.error('❌ Error registering slash commands:', error);
  }
});

// ==========================================
// 4. HANDLE SLASH COMMAND INTERACTIONS
// ==========================================
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // --- /ping ---
  if (interaction.commandName === 'ping') {
    const latency = Date.now() - interaction.createdTimestamp;
    return interaction.reply({
      content: `🏓 **Pong!** Bot Latency: \`${latency}ms\` | API Latency: \`${Math.round(client.ws.ping)}ms\``,
      ephemeral: true
    });
  }

  // --- /say ---
  if (interaction.commandName === 'say') {
    const msg = interaction.options.getString('message');
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

    await targetChannel.send(msg);
    return interaction.reply({
      content: `✅ Sent message to ${targetChannel}.`,
      ephemeral: true
    });
  }

  // --- /ticket info ---
  if (interaction.commandName === 'ticket') {
    const sub = interaction.options.getSubcommand();
    if (sub === 'info') {
      const ticketEmbed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('🎫 NekoSMP Support Tickets')
        .setDescription(
          'Need help with a bug, player report, ban appeal, or account issue?\n\n' +
          '• **How to Open a Ticket:** Head over to our support/ticket channel and click the **Create Ticket** button.\n' +
          '• **Response Time:** Staff will assist you as soon as possible—please avoid spamming pings!'
        )
        .setFooter({ text: 'NekoSMP Support' });

      return interaction.reply({ embeds: [ticketEmbed] });
    }
  }

  // --- /guide player ---
  if (interaction.commandName === 'guide') {
    const sub = interaction.options.getSubcommand();
    if (sub === 'player') {
      const guideEmbed = new EmbedBuilder()
        .setColor(0x22C55E)
        .setTitle('📖 NekoSMP Player Guide')
        .addFields(
          {
            name: '1️⃣ Joining the Server',
            value: 'Supports both **Minecraft Java & Bedrock**! Check the server IP channel for the latest address and port.'
          },
          {
            name: '2️⃣ Account Security',
            value: 'Use `/register <password> <password>` when joining for the first time, and `/login <password>` every time you return.'
          },
          {
            name: '3️⃣ Basic Commands',
            value: '• `/spawn` — Teleport back to spawn\n• `/sethome` & `/home` — Save and return to your base\n• `/tpa <player>` — Request to teleport to a friend\n• `/team` — Create or join a team'
          }
        )
        .setFooter({ text: 'Have fun on NekoSMP!' });

      return interaction.reply({ embeds: [guideEmbed] });
    }
  }

  // --- /order (AI Execution) ---
  if (interaction.commandName === 'order') {
    await interaction.deferReply({ ephemeral: true });

    const instruction = interaction.options.getString('instruction');
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `You are the official NekoSMP Minecraft server Discord bot. Execute the server owner's order: "${instruction}"`,
        config: {
          tools: botTools,
          temperature: 0.4
        }
      });

      const call = response.functionCalls?.[0];

      if (!call) {
        return interaction.editReply(`🤖 ${response.text || "I didn't know which action to run for that order."}`);
      }

      if (call.name === 'post_announcement') {
        const { message, ping_everyone } = call.args;
        const finalText = ping_everyone && !message.includes('@everyone')
          ? `@everyone\n\n${message}`
          : message;

        await targetChannel.send(finalText);
        return interaction.editReply(`✅ Done! Posted your announcement in ${targetChannel}.`);
      }

      if (call.name === 'lock_or_unlock_channel') {
        const { lock, reason } = call.args;
        await targetChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
          SendMessages: !lock
        });
        await targetChannel.send(lock ? `🔒 **Channel Locked:** ${reason}` : `🔓 **Channel Unlocked:** ${reason}`);
        return interaction.editReply(`✅ Done! ${lock ? 'Locked' : 'Unlocked'} ${targetChannel}.`);
      }
    } catch (err) {
      console.error(err);
      await interaction.editReply('❌ Something went wrong executing that order. Check your bot logs and GEMINI_API_KEY.');
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
