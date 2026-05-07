const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Configuration CORS pour Render
const io = socketIO(server, {
    cors: {
        origin: process.env.NODE_ENV === 'production' 
            ? ['https://ton-app.render.com', 'https://*.onrender.com']
            : "*",
        methods: ["GET", "POST"]
    }
});
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

const onlineUsers = new Map();

// Créer le dossier uploads s'il n'existe pas
const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// Configuration multer pour les uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, uniqueName);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Seules les images sont autorisées'));
        }
    }
});

// Servir les fichiers statiques uploads
app.use('/uploads', express.static('uploads'));

// ============ ROUTES API ============

// Inscription
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        
        const { data: existingUser } = await supabase
            .from('users')
            .select('id')
            .eq('email', email)
            .single();
        
        if (existingUser) {
            return res.status(400).json({ error: 'Email déjà utilisé' });
        }
        
        const passwordHash = await bcrypt.hash(password, 10);
        
        const { data: user, error } = await supabase
            .from('users')
            .insert([{ 
                username, 
                email, 
                password_hash: passwordHash,
                avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${username}`,
                status: 'offline'
            }])
            .select()
            .single();
        
        if (error) throw error;
        
        res.json({ 
            success: true, 
            user: { 
                id: user.id, 
                username: user.username, 
                email: user.email,
                avatar: user.avatar
            }
        });
    } catch (error) {
        console.error('Erreur inscription:', error);
        res.status(500).json({ error: error.message });
    }
});

// Connexion
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .single();
        
        if (error || !user) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }
        
        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }
        
        await supabase
            .from('users')
            .update({ status: 'online', last_seen: new Date() })
            .eq('id', user.id);
        
        res.json({ 
            success: true, 
            user: { 
                id: user.id, 
                username: user.username, 
                email: user.email,
                avatar: user.avatar
            }
        });
    } catch (error) {
        console.error('Erreur connexion:', error);
        res.status(500).json({ error: error.message });
    }
});

// Récupérer les utilisateurs
app.get('/api/users', async (req, res) => {
    try {
        const { userId } = req.query;
        
        const { data: users, error } = await supabase
            .from('users')
            .select('id, username, avatar, status')
            .neq('id', userId);
        
        if (error) throw error;
        res.json(users || []);
    } catch (error) {
        console.error('Erreur users:', error);
        res.json([]);
    }
});

// Récupérer les conversations
app.get('/api/conversations/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        
        const { data: participants, error } = await supabase
            .from('conversation_participants')
            .select(`
                conversation_id,
                conversations (
                    id,
                    updated_at
                )
            `)
            .eq('user_id', userId);
        
        if (error) throw error;
        
        const conversations = [];
        
        for (const p of participants || []) {
            const { data: otherParticipant } = await supabase
                .from('conversation_participants')
                .select(`
                    user_id,
                    users (id, username, avatar, status)
                `)
                .eq('conversation_id', p.conversation_id)
                .neq('user_id', userId)
                .limit(1);
            
            const { data: lastMessage } = await supabase
                .from('messages')
                .select('content, created_at')
                .eq('conversation_id', p.conversation_id)
                .order('created_at', { ascending: false })
                .limit(1);
            
            if (otherParticipant && otherParticipant[0]) {
                conversations.push({
                    _id: p.conversation_id,
                    contact: otherParticipant[0].users,
                    lastMessage: lastMessage?.[0]?.content || 'Nouvelle conversation',
                    lastMessageTime: lastMessage?.[0]?.created_at || p.conversations.updated_at
                });
            }
        }
        
        res.json(conversations);
    } catch (error) {
        console.error('Erreur conversations:', error);
        res.json([]);
    }
});

// Récupérer les messages d'une conversation
app.get('/api/messages/:conversationId', async (req, res) => {
    try {
        const { conversationId } = req.params;
        
        const { data: messages, error } = await supabase
            .from('messages')
            .select('id, content, sender_id, created_at, type, file_url')
            .eq('conversation_id', conversationId)
            .order('created_at', { ascending: true });
        
        if (error) throw error;
        res.json(messages || []);
    } catch (error) {
        console.error('Erreur messages:', error);
        res.json([]);
    }
});

// Mettre à jour l'avatar
app.post('/api/update-avatar', async (req, res) => {
    try {
        const { userId, avatarUrl } = req.body;
        
        await supabase
            .from('users')
            .update({ avatar: avatarUrl })
            .eq('id', userId);
        
        res.json({ success: true, avatar: avatarUrl });
    } catch (error) {
        console.error('Erreur avatar:', error);
        res.status(500).json({ error: error.message });
    }
});

// Upload d'image
app.post('/api/upload-image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Aucune image fournie' });
        }
        
        const protocol = process.env.NODE_ENV === 'production' ? 'https' : 'http';
        const host = req.get('host');
        const imageUrl = `${protocol}://${host}/uploads/${req.file.filename}`;
        res.json({ success: true, imageUrl: imageUrl });
    } catch (error) {
        console.error('Erreur upload:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============ WEBSOCKET ============

io.on('connection', (socket) => {
    console.log('🔌 Nouvelle connexion:', socket.id);
    
    socket.on('user-connected', async (userId) => {
        onlineUsers.set(userId, socket.id);
        socket.userId = userId;
        
        await supabase
            .from('users')
            .update({ status: 'online', last_seen: new Date() })
            .eq('id', userId);
        
        socket.broadcast.emit('user-status', { userId, status: 'online' });
        console.log(`👤 Utilisateur ${userId} connecté`);
    });
    
    socket.on('send-message', async (data) => {
        try {
            const { senderId, receiverId, message, conversationId, type, fileUrl } = data;
            
            let convId = conversationId;
            
            if (!convId) {
                const { data: newConv, error: convError } = await supabase
                    .from('conversations')
                    .insert({ is_group: false })
                    .select()
                    .single();
                
                if (convError) {
                    console.error('Erreur création conversation:', convError);
                    return;
                }
                
                convId = newConv.id;
                
                await supabase
                    .from('conversation_participants')
                    .insert([
                        { conversation_id: convId, user_id: senderId },
                        { conversation_id: convId, user_id: receiverId }
                    ]);
            }
            
            const { data: newMessage, error: msgError } = await supabase
                .from('messages')
                .insert({
                    conversation_id: convId,
                    sender_id: senderId,
                    content: message,
                    type: type || 'text',
                    file_url: fileUrl || null,
                    created_at: new Date().toISOString(),
                    read: false
                })
                .select()
                .single();
            
            if (msgError) {
                console.error('Erreur insertion message:', msgError);
                socket.emit('message-error', { error: msgError.message });
                return;
            }
            
            console.log('✅ Message sauvegardé:', newMessage);
            
            await supabase
                .from('conversations')
                .update({ updated_at: new Date().toISOString() })
                .eq('id', convId);
            
            socket.emit('message-sent', newMessage);
            
            const receiverSocketId = onlineUsers.get(receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('new-message', newMessage);
                console.log(`📤 Message envoyé à ${receiverId}`);
            }
            
        } catch (error) {
            console.error('❌ Erreur envoi message:', error);
            socket.emit('message-error', { error: error.message });
        }
    });
    
    socket.on('typing', (data) => {
        const { senderId, receiverId, isTyping } = data;
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
            io.to(receiverSocketId).emit('user-typing', { senderId, isTyping });
        }
    });
    
    socket.on('disconnect', async () => {
        if (socket.userId) {
            onlineUsers.delete(socket.userId);
            
            await supabase
                .from('users')
                .update({ status: 'offline', last_seen: new Date() })
                .eq('id', socket.userId);
            
            socket.broadcast.emit('user-status', { userId: socket.userId, status: 'offline' });
            console.log(`👋 Utilisateur ${socket.userId} déconnecté`);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Serveur démarré sur http://0.0.0.0:${PORT}`);
    console.log(`📡 Mode: ${process.env.NODE_ENV || 'development'}`);
});