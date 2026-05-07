// ============ CONFIGURATION ============
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '192.168.56.1'
    ? 'http://localhost:3000/api'
    : `${window.location.protocol}//${window.location.host}/api`;

let socket = null;
let currentUser = null;
let currentConversation = null;
let typingTimeout = null;
let isDarkMode = false;

// ============ DÉTECTION DE LA PAGE ============
const currentPage = window.location.pathname;

// ============ PAGE LOGIN (index.html) ============
if (currentPage === '/' || currentPage === '/index.html') {
    // Rediriger si déjà connecté
    if (localStorage.getItem('userId') && localStorage.getItem('user')) {
        window.location.href = '/conversations.html';
    }

    // Login form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;
            
            try {
                const response = await fetch(`${API_URL}/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                
                const data = await response.json();
                if (data.success) {
                    currentUser = data.user;
                    localStorage.setItem('userId', currentUser.id);
                    localStorage.setItem('user', JSON.stringify(currentUser));
                    window.location.href = '/conversations.html';
                } else {
                    alert(data.error);
                }
            } catch (error) {
                alert('Erreur de connexion');
            }
        });
    }

    // Register form
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('registerUsername').value;
            const email = document.getElementById('registerEmail').value;
            const password = document.getElementById('registerPassword').value;
            const confirmPassword = document.getElementById('registerConfirmPassword').value;
            
            if (password !== confirmPassword) {
                alert('Les mots de passe ne correspondent pas');
                return;
            }
            
            if (password.length < 6) {
                alert('Le mot de passe doit contenir au moins 6 caractères');
                return;
            }
            
            try {
                const response = await fetch(`${API_URL}/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, email, password })
                });
                
                const data = await response.json();
                if (data.success) {
                    alert('✨ Inscription réussie ! Connectez-vous maintenant.');
                    const loginTab = document.querySelector('[data-tab="login"]');
                    if (loginTab) loginTab.click();
                    const loginEmail = document.getElementById('loginEmail');
                    if (loginEmail) loginEmail.value = email;
                } else {
                    alert(data.error);
                }
            } catch (error) {
                alert('Erreur lors de l\'inscription');
            }
        });
    }

    // Tab switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.auth-form').forEach(form => form.classList.remove('active'));
            const form = document.getElementById(`${tab}Form`);
            if (form) form.classList.add('active');
        });
    });
}

// ============ PAGE CONVERSATIONS (conversations.html) ============
else if (currentPage.includes('/conversations.html')) {
    // Vérifier si l'utilisateur est connecté
    const savedUser = localStorage.getItem('user');
    if (!savedUser) {
        window.location.href = '/index.html';
    }
    
    currentUser = JSON.parse(savedUser);
    
    // DOM Elements
    const userName = document.getElementById('userName');
    const userAvatar = document.getElementById('userAvatar');
    const userStatus = document.getElementById('userStatus');
    const conversationsList = document.getElementById('conversationsList');
    const searchInput = document.getElementById('searchInput');
    const newChatBtn = document.getElementById('newChatBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const themeBtn = document.getElementById('themeBtn');
    const avatarContainer = document.getElementById('avatarContainer');
    const newChatModal = document.getElementById('newChatModal');
    const usersList = document.getElementById('usersList');
    const avatarModal = document.getElementById('avatarModal');
    const avatarPreview = document.getElementById('avatarPreview');
    const avatarUpload = document.getElementById('avatarUpload');
    const randomAvatarBtn = document.getElementById('randomAvatarBtn');
    const saveAvatarBtn = document.getElementById('saveAvatarBtn');
    const avatarGallery = document.getElementById('avatarGallery');
    const notificationSound = document.getElementById('notificationSound');
    
    // Initialisation
    if (userName) userName.textContent = currentUser.username;
    if (userAvatar) {
        userAvatar.src = currentUser.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.username}`;
    }
    if (userStatus) userStatus.textContent = 'En ligne';
    
    // Connexion WebSocket
    const socketUrl = window.location.hostname === 'localhost' || window.location.hostname === '192.168.56.1'
        ? 'http://localhost:3000'
        : window.location.origin;
    
    socket = io(socketUrl);
    socket.emit('user-connected', currentUser.id);
    
    // Socket listeners
    socket.on('new-message', () => {
        loadConversations();
    });
    
    socket.on('user-status', (data) => {
        updateUserStatusInList(data.userId, data.status);
    });
    
    // Charger les conversations
    async function loadConversations() {
        try {
            const response = await fetch(`${API_URL}/conversations/${currentUser.id}`);
            const conversations = await response.json();
            
            if (!conversations || conversations.length === 0) {
                if (conversationsList) {
                    conversationsList.innerHTML = `
                        <div class="empty-state">
                            <i class="fas fa-shield-alt" style="font-size: 48px; opacity: 0.3;"></i>
                            <p>Aucun canal sécurisé</p>
                            <small>Cliquez sur <i class="fas fa-plus-circle"></i> pour créer un nouveau canal</small>
                        </div>`;
                }
                return;
            }
            
            if (conversationsList) {
                conversationsList.innerHTML = '';
                conversations.forEach(conv => {
                    if (conv.contact) {
                        const convElement = createConversationElement(conv);
                        conversationsList.appendChild(convElement);
                    }
                });
            }
        } catch (error) {
            console.error('Erreur:', error);
            if (conversationsList) {
                conversationsList.innerHTML = '<div class="empty-state">❌ Erreur de chargement</div>';
            }
        }
    }
    
    function createConversationElement(conversation) {
        const div = document.createElement('div');
        div.className = 'conversation-item';
        div.innerHTML = `
            <img src="${conversation.contact.avatar}" class="avatar" onerror="this.src='https://api.dicebear.com/7.x/avataaars/svg?seed=${conversation.contact.username}'">
            <div class="conversation-info">
                <div class="conversation-name">${escapeHtml(conversation.contact.username)}</div>
                <div class="last-message">${escapeHtml(conversation.lastMessage)}</div>
            </div>
            <div class="message-time">
                ${formatTime(new Date(conversation.lastMessageTime))}
                <div class="user-status-dot ${conversation.contact.status === 'online' ? 'online' : 'offline'}"></div>
            </div>
        `;
        
        div.addEventListener('click', () => {
            goToChat(conversation._id, conversation.contact.username, conversation.contact.avatar);
        });
        
        return div;
    }
    
    function updateUserStatusInList(userId, status) {
        const conversationItems = document.querySelectorAll('.conversation-item');
        conversationItems.forEach(item => {
            const statusDot = item.querySelector('.user-status-dot');
            if (statusDot) {
                statusDot.className = `user-status-dot ${status === 'online' ? 'online' : 'offline'}`;
            }
        });
    }
    
    // Navigation
    function goToChat(conversationId, contactName, contactAvatar) {
        localStorage.setItem('currentConversationId', conversationId);
        localStorage.setItem('currentContactName', contactName);
        localStorage.setItem('currentContactAvatar', contactAvatar);
        window.location.href = '/chat.html';
    }
    
    // Logout
    function logout() {
        if (socket) socket.disconnect();
        localStorage.clear();
        window.location.href = '/index.html';
    }
    
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }
    
    // Theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') toggleTheme();
    
    function toggleTheme() {
        isDarkMode = !isDarkMode;
        if (isDarkMode) {
            document.body.style.background = '#1a1a1a';
            if (themeBtn) themeBtn.innerHTML = '<i class="fas fa-sun"></i>';
            localStorage.setItem('theme', 'dark');
        } else {
            document.body.style.background = '';
            if (themeBtn) themeBtn.innerHTML = '<i class="fas fa-moon"></i>';
            localStorage.setItem('theme', 'light');
        }
    }
    
    if (themeBtn) {
        themeBtn.addEventListener('click', toggleTheme);
    }
    
    // Nouvelle conversation
    async function openNewChatModal() {
        try {
            const response = await fetch(`${API_URL}/users?userId=${currentUser.id}`);
            const users = await response.json();
            
            if (!users || users.length === 0) {
                if (usersList) {
                    usersList.innerHTML = '<div class="empty-state">👥 Aucun autre utilisateur trouvé</div>';
                }
                return;
            }
            
            if (usersList) {
                usersList.innerHTML = '';
                users.forEach(user => {
                    const userElement = document.createElement('div');
                    userElement.className = 'user-item';
                    userElement.innerHTML = `
                        <img src="${user.avatar}" class="avatar" onerror="this.src='https://api.dicebear.com/7.x/avataaars/svg?seed=${user.username}'">
                        <div>
                            <div class="user-name">${escapeHtml(user.username)}</div>
                            <div class="user-status ${user.status === 'online' ? 'online' : 'offline'}">
                                ${user.status === 'online' ? '🟢 En ligne' : '⚫ Hors ligne'}
                            </div>
                        </div>
                    `;
                    userElement.addEventListener('click', () => startNewConversation(user));
                    usersList.appendChild(userElement);
                });
            }
            
            if (newChatModal) newChatModal.style.display = 'flex';
            
            const searchUserInput = document.getElementById('searchUserInput');
            if (searchUserInput) {
                searchUserInput.value = '';
                searchUserInput.addEventListener('input', filterUsers);
            }
        } catch (error) {
            console.error('Erreur:', error);
        }
    }
    
    function filterUsers() {
        const searchTerm = document.getElementById('searchUserInput')?.value.toLowerCase() || '';
        const userItems = document.querySelectorAll('#usersList .user-item');
        userItems.forEach(item => {
            const name = item.querySelector('.user-name')?.textContent.toLowerCase() || '';
            item.style.display = name.includes(searchTerm) ? 'flex' : 'none';
        });
    }
    
    function closeNewChatModal() {
        if (newChatModal) newChatModal.style.display = 'none';
    }
    
    function startNewConversation(user) {
        if (!socket) return;
        
        socket.emit('send-message', {
            senderId: currentUser.id,
            receiverId: user.id,
            message: "Salut ! 👋 Canal sécurisé établi.",
            conversationId: null,
            type: 'text'
        });
        
        closeNewChatModal();
        setTimeout(() => {
            loadConversations();
            showToast(`🔐 Canal sécurisé avec ${user.username} établi !`, 'success');
        }, 1000);
    }
    
    if (newChatBtn) {
        newChatBtn.addEventListener('click', openNewChatModal);
    }
    
    window.closeNewChatModal = closeNewChatModal;
    
    // Avatar
    loadAvatarGallery();
    
    function loadAvatarGallery() {
        const avatars = [
            'https://api.dicebear.com/7.x/avataaars/svg?seed=agent1',
            'https://api.dicebear.com/7.x/avataaars/svg?seed=agent2',
            'https://api.dicebear.com/7.x/avataaars/svg?seed=agent3',
            'https://api.dicebear.com/7.x/avataaars/svg?seed=agent4'
        ];
        
        if (avatarGallery) {
            avatarGallery.innerHTML = avatars.map(avatar => `
                <img src="${avatar}" class="gallery-item" onclick="window.selectAvatar('${avatar}')">
            `).join('');
        }
    }
    
    window.selectAvatar = function(avatarUrl) {
        if (avatarPreview) avatarPreview.src = avatarUrl;
    };
    
    async function updateAvatar(avatarUrl) {
        try {
            const response = await fetch(`${API_URL}/update-avatar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: currentUser.id, avatarUrl })
            });
            
            const data = await response.json();
            if (data.success) {
                currentUser.avatar = avatarUrl;
                if (userAvatar) userAvatar.src = avatarUrl;
                localStorage.setItem('user', JSON.stringify(currentUser));
                showToast('Photo de profil mise à jour !', 'success');
                closeAvatarModal();
            }
        } catch (error) {
            console.error('Erreur:', error);
        }
    }
    
    function closeAvatarModal() {
        if (avatarModal) avatarModal.style.display = 'none';
    }
    
    window.closeAvatarModal = closeAvatarModal;
    
    if (avatarContainer) {
        avatarContainer.addEventListener('click', () => {
            if (avatarPreview) avatarPreview.src = currentUser.avatar;
            if (avatarModal) avatarModal.style.display = 'flex';
        });
    }
    
    if (randomAvatarBtn) {
        randomAvatarBtn.addEventListener('click', () => {
            const randomSeed = Math.random().toString(36).substring(7);
            const randomAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${randomSeed}`;
            if (avatarPreview) avatarPreview.src = randomAvatar;
        });
    }
    
    if (saveAvatarBtn) {
        saveAvatarBtn.addEventListener('click', async () => {
            if (avatarPreview) await updateAvatar(avatarPreview.src);
        });
    }
    
    if (avatarUpload) {
        avatarUpload.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file && avatarPreview) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    if (avatarPreview) avatarPreview.src = event.target.result;
                };
                reader.readAsDataURL(file);
                await updateAvatar(avatarPreview.src);
            }
        });
    }
    
    function filterConversations() {
        if (!searchInput) return;
        const searchTerm = searchInput.value.toLowerCase();
        const items = document.querySelectorAll('.conversation-item');
        items.forEach(item => {
            const name = item.querySelector('.conversation-name')?.textContent.toLowerCase() || '';
            item.style.display = name.includes(searchTerm) ? 'flex' : 'none';
        });
    }
    
    if (searchInput) {
        searchInput.addEventListener('input', filterConversations);
    }
    
    // Charger les conversations au démarrage
    loadConversations();
}

// ============ PAGE CHAT (chat.html) ============
else if (currentPage.includes('/chat.html')) {
    // Vérifier si l'utilisateur est connecté
    const savedUser = localStorage.getItem('user');
    if (!savedUser) {
        window.location.href = '/index.html';
    }
    
    currentUser = JSON.parse(savedUser);
    
    // Récupérer les infos de la conversation
    const conversationId = localStorage.getItem('currentConversationId');
    const contactName = localStorage.getItem('currentContactName');
    const contactAvatar = localStorage.getItem('currentContactAvatar');
    
    if (!conversationId) {
        window.location.href = '/conversations.html';
    }
    
    // DOM Elements
    const chatContactName = document.getElementById('chatContactName');
    const chatContactAvatar = document.getElementById('chatContactAvatar');
    const messagesList = document.getElementById('messagesList');
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    const backBtn = document.getElementById('backToConversationsBtn');
    const attachImageBtn = document.getElementById('attachImageBtn');
    const emojiBtn = document.getElementById('emojiBtn');
    const attachFileBtn = document.getElementById('attachFileBtn');
    const typingIndicator = document.getElementById('typingIndicator');
    const typingText = document.getElementById('typingText');
    const notificationSound = document.getElementById('notificationSound');
    
    // Initialiser l'affichage
    if (chatContactName) chatContactName.textContent = contactName;
    if (chatContactAvatar) {
        chatContactAvatar.src = contactAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${contactName}`;
    }
    
    // Connexion WebSocket
    const socketUrl = window.location.hostname === 'localhost' || window.location.hostname === '192.168.56.1'
        ? 'http://localhost:3000'
        : window.location.origin;
    
    socket = io(socketUrl);
    socket.emit('user-connected', currentUser.id);
    
    currentConversation = { _id: conversationId, contact: { id: null, username: contactName, avatar: contactAvatar } };
    
    // Socket listeners
    socket.on('new-message', (message) => {
        if (message.conversation_id === conversationId) {
            playNotificationSound();
            displayMessage(message, false);
            scrollToBottom();
        }
    });
    
    socket.on('user-typing', (data) => {
        if (typingIndicator) {
            typingIndicator.style.display = data.isTyping ? 'flex' : 'none';
            if (typingText && data.isTyping) typingText.textContent = `${contactName} écrit...`;
        }
    });
    
    // Charger les messages
    async function loadMessages() {
        try {
            const response = await fetch(`${API_URL}/messages/${conversationId}`);
            const messages = await response.json();
            
            if (messagesList) messagesList.innerHTML = '';
            
            if (messages && messages.length > 0) {
                messages.forEach(msg => {
                    displayMessage(msg, msg.sender_id === currentUser.id);
                });
            } else if (messagesList) {
                messagesList.innerHTML = `
                    <div class="welcome-message">
                        <div class="encryption-badge">
                            <i class="fas fa-shield-alt"></i>
                            <span>CANAL SÉCURISÉ</span>
                        </div>
                        <div class="matrix-symbol">⟁</div>
                        <p>Aucun message pour le moment</p>
                        <small>Soyez le premier à transmettre</small>
                    </div>`;
            }
            
            scrollToBottom();
        } catch (error) {
            console.error('Erreur chargement messages:', error);
        }
    }
    
    function displayMessage(message, isSent) {
        const msgElement = document.createElement('div');
        msgElement.className = `message ${isSent ? 'sent' : 'received'}`;
        
        let messageText = message.content || 'Message';
        
        msgElement.innerHTML = `
            <div class="message-text">${escapeHtml(messageText)}</div>
            <div class="message-time">${formatTime(new Date(message.created_at))}</div>
        `;
        
        if (messagesList) messagesList.appendChild(msgElement);
        scrollToBottom();
    }
    
    function sendMessage() {
        if (!messageInput || !messageInput.value.trim()) return;
        
        const messageText = messageInput.value.trim();
        
        // Récupérer l'ID du contact (on fait une requête)
        fetch(`${API_URL}/users?userId=${currentUser.id}`)
            .then(res => res.json())
            .then(users => {
                const contact = users.find(u => u.username === contactName);
                if (contact && socket) {
                    socket.emit('send-message', {
                        senderId: currentUser.id,
                        receiverId: contact.id,
                        message: messageText,
                        conversationId: conversationId,
                        type: 'text'
                    });
                }
            });
        
        // Afficher temporairement
        const tempMessage = {
            id: 'temp_' + Date.now(),
            content: messageText,
            sender_id: currentUser.id,
            created_at: new Date().toISOString()
        };
        displayMessage(tempMessage, true);
        
        messageInput.value = '';
        messageInput.focus();
    }
    
    function sendTypingIndicator(isTyping) {
        // Récupérer l'ID du contact
        fetch(`${API_URL}/users?userId=${currentUser.id}`)
            .then(res => res.json())
            .then(users => {
                const contact = users.find(u => u.username === contactName);
                if (contact && socket) {
                    socket.emit('typing', {
                        senderId: currentUser.id,
                        receiverId: contact.id,
                        isTyping: isTyping
                    });
                }
            });
    }
    
    function playNotificationSound() {
        if (notificationSound) {
            notificationSound.play().catch(e => console.log('Audio non supporté'));
        }
    }
    
    function scrollToBottom() {
        const container = document.getElementById('messagesContainer');
        if (container) container.scrollTop = container.scrollHeight;
    }
    
    // Event listeners
    if (sendBtn) {
        sendBtn.addEventListener('click', sendMessage);
    }
    
    if (messageInput) {
        messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
        
        messageInput.addEventListener('input', () => {
            sendTypingIndicator(true);
            clearTimeout(typingTimeout);
            typingTimeout = setTimeout(() => sendTypingIndicator(false), 1000);
        });
    }
    
    if (backBtn) {
        backBtn.addEventListener('click', () => {
            window.location.href = '/conversations.html';
        });
    }
    
    if (attachImageBtn) {
        attachImageBtn.addEventListener('click', () => {
            showToast('📸 Upload d\'image bientôt disponible', 'info');
        });
    }
    
    if (attachFileBtn) {
        attachFileBtn.addEventListener('click', () => {
            showToast('📎 Upload de fichier bientôt disponible', 'info');
        });
    }
    
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: ${type === 'success' ? '#00ff88' : '#ff3333'};
            color: #0a0a0a;
            padding: 12px 24px;
            border-radius: 8px;
            z-index: 10000;
            font-family: monospace;
            font-weight: bold;
        `;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
    
    // Charger les messages
    loadMessages();
}

// ============ UTILITAIRES GLOBAUX ============
function formatTime(date) {
    if (!date || isNaN(new Date(date).getTime())) return 'Maintenant';
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;
    
    if (diff < 60000) return 'À l\'instant';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} min`;
    if (diff < 86400000) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

console.log('📱 Script chargé - Page:', currentPage);