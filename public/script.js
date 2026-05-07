// ============ CONFIGURATION ============
// Remplacer la ligne API_URL par celle-ci
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '192.168.56.1'
    ? 'http://localhost:3000/api'
    : `${window.location.protocol}//${window.location.host}/api`;
    
let socket = null;
let currentUser = null;
let currentConversation = null;
let typingTimeout = null;
let isDarkMode = false;

// DOM Elements avec vérifications
const loadingScreen = document.getElementById('loadingScreen');
const authScreen = document.getElementById('authScreen');
const appScreen = document.getElementById('appScreen');
const conversationsList = document.getElementById('conversationsList');
const messagesList = document.getElementById('messagesList');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const newChatBtn = document.getElementById('newChatBtn');
const logoutBtn = document.getElementById('logoutBtn');
const themeBtn = document.getElementById('themeBtn');
const chatHeader = document.getElementById('chatHeader');
const messageInputArea = document.getElementById('messageInputArea');
const userAvatar = document.getElementById('userAvatar');
const userName = document.getElementById('userName');
const userStatus = document.getElementById('userStatus');
const chatContactName = document.getElementById('chatContactName');
const chatContactAvatar = document.getElementById('chatContactAvatar');
const chatContactStatus = document.getElementById('chatContactStatus');
const newChatModal = document.getElementById('newChatModal');
const usersList = document.getElementById('usersList');
const searchInput = document.getElementById('searchInput');
const typingIndicator = document.getElementById('typingIndicator');
const typingText = document.getElementById('typingText');
const avatarContainer = document.getElementById('avatarContainer');
const avatarModal = document.getElementById('avatarModal');
const avatarPreview = document.getElementById('avatarPreview');
const avatarUpload = document.getElementById('avatarUpload');
const randomAvatarBtn = document.getElementById('randomAvatarBtn');
const saveAvatarBtn = document.getElementById('saveAvatarBtn');
const avatarGallery = document.getElementById('avatarGallery');
const notificationSound = document.getElementById('notificationSound');
const attachImageBtn = document.getElementById('attachImageBtn');
const emojiPickerBtn = document.getElementById('emojiPickerBtn');
const emojiBtn = document.getElementById('emojiBtn');
const attachFileBtn = document.getElementById('attachFileBtn');
const messageSearch = document.getElementById('messageSearch');
const messageSearchInput = document.getElementById('messageSearchInput');
const closeSearchBtn = document.getElementById('closeSearchBtn');

// Masquer l'écran de chargement
setTimeout(() => {
    if (loadingScreen) loadingScreen.style.display = 'none';
}, 1000);

// ============ AUTHENTIFICATION ============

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
                initApp();
            } else {
                alert(data.error);
            }
        } catch (error) {
            alert('Erreur de connexion');
        }
    });
}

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

// ============ INITIALISATION ============

async function initApp() {
    console.log('🚀 Initialisation de l\'application...');
    
    const savedUser = localStorage.getItem('user');
    if (savedUser && !currentUser) {
        currentUser = JSON.parse(savedUser);
    }
    
    if (!currentUser) return;
    
    if (authScreen) authScreen.style.display = 'none';
    if (appScreen) appScreen.style.display = 'flex';
    
    if (userName) userName.textContent = currentUser.username;
    if (userAvatar) {
        userAvatar.src = currentUser.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.username}`;
    }
    if (userStatus) userStatus.textContent = 'En ligne';
    
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') toggleTheme();
    
    const socketUrl = window.location.hostname === 'localhost' || window.location.hostname === '192.168.56.1'
        ? 'http://localhost:3000'
        : window.location.origin;
    
    socket = io(socketUrl);
    socket.emit('user-connected', currentUser.id);
    
    setupSocketListeners();
    await loadConversations();
    
    if (searchInput) searchInput.addEventListener('input', filterConversations);
    loadAvatarGallery();
    initAppEvents();
    
    console.log('✅ Application initialisée');
}

function initAppEvents() {
    // Bouton d'envoi
    if (sendBtn) {
        sendBtn.addEventListener('click', sendMessage);
        console.log('✅ sendBtn initialisé');
    }
    
    // Bouton nouvelle conversation
    if (newChatBtn) {
        newChatBtn.addEventListener('click', () => {
            console.log('➕ Nouvelle conversation cliqué');
            openNewChatModal();
        });
        console.log('✅ newChatBtn initialisé');
    }
    
    // Bouton déconnexion
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            console.log('🚪 Déconnexion cliqué');
            logout();
        });
        console.log('✅ logoutBtn initialisé');
    }
    
    // Bouton thème
    if (themeBtn) {
        themeBtn.addEventListener('click', toggleTheme);
    }
    
    // Avatar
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
            if (avatarPreview) {
                await updateAvatar(avatarPreview.src);
            }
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
    
    // Input message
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
    
    // Upload image
    if (attachImageBtn) {
        attachImageBtn.addEventListener('click', uploadImage);
    }
    
    if (attachFileBtn) {
        attachFileBtn.addEventListener('click', () => {
            showToast('📎 Upload de fichier bientôt disponible', 'info');
        });
    }
    
    // Recherche messages
    if (closeSearchBtn) {
        closeSearchBtn.addEventListener('click', () => {
            if (messageSearch) messageSearch.style.display = 'none';
            searchInMessages('');
        });
    }
    
    if (messageSearchInput) {
        messageSearchInput.addEventListener('input', (e) => {
            searchInMessages(e.target.value);
        });
    }
    
    // Ctrl+F pour rechercher
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            if (messageSearch) messageSearch.style.display = 'flex';
            if (messageSearchInput) messageSearchInput.focus();
        }
    });
}

// ============ DÉCONNEXION ============

function logout() {
    console.log('🔓 Déconnexion en cours...');
    if (socket) socket.disconnect();
    localStorage.removeItem('userId');
    localStorage.removeItem('user');
    currentUser = null;
    currentConversation = null;
    
    if (authScreen) authScreen.style.display = 'flex';
    if (appScreen) appScreen.style.display = 'none';
    
    showToast('Déconnexion réussie', 'success');
}

// ============ NOUVELLE CONVERSATION ============

async function openNewChatModal() {
    console.log('📂 Ouverture du modal nouvelle conversation...');
    
    if (!currentUser) {
        console.log('❌ Pas d\'utilisateur connecté');
        return;
    }
    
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
        if (usersList) {
            usersList.innerHTML = '<div class="empty-state">❌ Erreur de chargement</div>';
        }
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
    console.log('💬 Démarrage conversation avec:', user.username);
    
    if (!socket) return;
    
    socket.emit('send-message', {
        senderId: currentUser.id,
        receiverId: user.id,
        message: "Salut ! 👋 Je suis ravi de te rencontrer sur QuickChat !",
        conversationId: null,
        type: 'text'
    });
    
    closeNewChatModal();
    setTimeout(() => {
        loadConversations();
        showToast(`💬 Conversation démarrée avec ${user.username} !`, 'success');
    }, 1000);
}

// ============ SOCKET LISTENERS ============

function setupSocketListeners() {
    if (!socket) return;
    
    socket.on('new-message', (message) => {
        if (currentConversation && (message.conversation_id === currentConversation._id || message.conversationId === currentConversation._id)) {
            playNotificationSound();
            displayMessage(message, false);
            scrollToBottom();
        }
        loadConversations();
    });
    
    socket.on('message-sent', (message) => {
        console.log('Message envoyé:', message);
    });
    
    socket.on('user-typing', (data) => {
        if (currentConversation && data.senderId === currentConversation.contact?.id) {
            if (typingIndicator) typingIndicator.style.display = data.isTyping ? 'flex' : 'none';
            if (typingText && data.isTyping) typingText.textContent = `${currentConversation.contact.username} écrit...`;
        }
    });
    
    socket.on('user-status', (data) => {
        if (currentConversation && currentConversation.contact?.id === data.userId) {
            updateContactStatus(data.status);
        }
        updateUserStatusInList(data.userId, data.status);
    });
    
    socket.on('message-error', (data) => {
        console.error('Erreur:', data.error);
        showToast('Erreur lors de l\'envoi du message', 'error');
    });
}

// ============ CONVERSATIONS ============

async function loadConversations() {
    try {
        const response = await fetch(`${API_URL}/conversations/${currentUser.id}`);
        const conversations = await response.json();
        
        if (!conversations || conversations.length === 0) {
            if (conversationsList) {
                conversationsList.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-comments" style="font-size: 48px; opacity: 0.3;"></i>
                        <p>Aucune conversation</p>
                        <small>Cliquez sur ✏️ pour démarrer une discussion</small>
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
    div.className = `conversation-item ${currentConversation?._id === conversation._id ? 'active' : ''}`;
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
    
    div.addEventListener('click', () => openConversation(conversation));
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

// ============ MESSAGES ============

async function openConversation(conversation) {
    currentConversation = conversation;
    
    if (chatHeader) chatHeader.style.display = 'flex';
    if (messageInputArea) messageInputArea.style.display = 'flex';
    if (chatContactName) chatContactName.textContent = conversation.contact.username;
    if (chatContactAvatar) {
        chatContactAvatar.src = conversation.contact.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${conversation.contact.username}`;
    }
    updateContactStatus(conversation.contact.status);
    
    try {
        const response = await fetch(`${API_URL}/messages/${conversation._id}`);
        const messages = await response.json();
        
        if (messagesList) messagesList.innerHTML = '';
        
        if (messages && messages.length > 0) {
            messages.forEach(msg => {
                displayMessage(msg, msg.sender_id === currentUser.id);
            });
        } else if (messagesList) {
            messagesList.innerHTML = `
                <div class="welcome-message">
                    <i class="fas fa-comment-dots"></i>
                    <h3>${escapeHtml(conversation.contact.username)}</h3>
                    <p>Envoyez un message pour démarrer la conversation</p>
                </div>`;
        }
        
        scrollToBottom();
        if (messageInput) messageInput.focus();
    } catch (error) {
        console.error('Erreur chargement messages:', error);
        if (messagesList) {
            messagesList.innerHTML = `<div class="empty-state">❌ Erreur de chargement</div>`;
        }
    }
}

function displayMessage(message, isSent) {
    const msgElement = document.createElement('div');
    msgElement.className = `message ${isSent ? 'sent' : 'received'}`;
    
    let messageText = 'Message';
    
    if (message.content) {
        messageText = message.content;
    } else if (message.encrypted_content) {
        messageText = '🔒 Message chiffré';
    } else if (message.file_url && message.type === 'image') {
        messageText = `📷 Image`;
    } else {
        messageText = message.text || 'Message reçu';
    }
    
    if (message.type === 'image' && message.file_url) {
        msgElement.innerHTML = `
            <img src="${message.file_url}" class="message-image" style="max-width: 200px; max-height: 150px; border-radius: 10px; margin-bottom: 5px; cursor: pointer;" onclick="window.open('${message.file_url}', '_blank')">
            <div class="message-time">${formatTime(new Date(message.created_at || message.time || Date.now()))}</div>
        `;
    } else {
        msgElement.innerHTML = `
            <div class="message-text">${escapeHtml(messageText)}</div>
            <div class="message-time">${formatTime(new Date(message.created_at || message.time || Date.now()))}</div>
        `;
    }
    
    if (messagesList) messagesList.appendChild(msgElement);
    scrollToBottom();
}

function sendMessage() {
    if (!messageInput || !messageInput.value.trim() || !currentConversation || !currentUser) return;
    
    const receiverId = currentConversation.contact.id;
    const messageText = messageInput.value.trim();
    
    if (socket) {
        socket.emit('send-message', {
            senderId: currentUser.id,
            receiverId: receiverId,
            message: messageText,
            conversationId: currentConversation._id,
            type: 'text'
        });
    }
    
    // Afficher temporairement
    const tempMessage = {
        id: 'temp_' + Date.now(),
        content: messageText,
        sender_id: currentUser.id,
        created_at: new Date().toISOString()
    };
    displayMessage(tempMessage, true);
    
    messageInput.value = '';
    if (messageInput) messageInput.focus();
}

function sendTypingIndicator(isTyping) {
    if (!currentConversation?.contact?.id || !socket) return;
    
    socket.emit('typing', {
        senderId: currentUser.id,
        receiverId: currentConversation.contact.id,
        isTyping: isTyping
    });
}

// ============ AVATAR MANAGEMENT ============

function loadAvatarGallery() {
    const avatars = [
        'https://api.dicebear.com/7.x/avataaars/svg?seed=1',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=2',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=3',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=4',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=5',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=6',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=7',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=8'
    ];
    
    if (avatarGallery) {
        avatarGallery.innerHTML = avatars.map(avatar => `
            <img src="${avatar}" class="gallery-item" onclick="window.selectAvatar('${avatar}')">
        `).join('');
    }
}

function selectAvatar(avatarUrl) {
    if (avatarPreview) avatarPreview.src = avatarUrl;
}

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
        showToast('Erreur lors de la mise à jour', 'error');
    }
}

function closeAvatarModal() {
    if (avatarModal) avatarModal.style.display = 'none';
}

// ============ UPLOAD IMAGE ============

function uploadImage() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file || !currentConversation) return;
        
        const formData = new FormData();
        formData.append('image', file);
        
        showToast('📤 Upload en cours...', 'info');
        
        try {
            const response = await fetch(`${API_URL}/upload-image`, {
                method: 'POST',
                body: formData
            });
            
            const data = await response.json();
            if (data.success && socket) {
                socket.emit('send-message', {
                    senderId: currentUser.id,
                    receiverId: currentConversation.contact.id,
                    message: '📷 Image',
                    conversationId: currentConversation._id,
                    type: 'image',
                    fileUrl: data.imageUrl
                });
                showToast('✅ Image envoyée !', 'success');
            }
        } catch (error) {
            console.error('Erreur upload:', error);
            showToast('❌ Erreur lors de l\'upload', 'error');
        }
    };
    input.click();
}

// ============ RECHERCHE DANS LES MESSAGES ============

let currentSearchTerm = '';

function searchInMessages(searchTerm) {
    currentSearchTerm = searchTerm.toLowerCase();
    const messages = document.querySelectorAll('.message');
    
    messages.forEach(msg => {
        const text = msg.querySelector('.message-text')?.textContent.toLowerCase() || '';
        if (searchTerm && text.includes(searchTerm)) {
            msg.style.display = 'flex';
            msg.style.background = '#ffeb3b20';
        } else if (!searchTerm) {
            msg.style.display = 'flex';
            msg.style.background = '';
        } else {
            msg.style.display = 'none';
        }
    });
}

// ============ EMOJIS ============

function initEmojiPicker() {
    if (window.EmojiMart && messageInput) {
        const picker = new window.EmojiMart.Picker({
            onEmojiSelect: (emoji) => {
                messageInput.value += emoji.native;
                messageInput.focus();
            },
            theme: isDarkMode ? 'dark' : 'light',
            categories: ['people', 'nature', 'foods', 'activity', 'places', 'objects', 'symbols', 'flags']
        });
        
        document.body.appendChild(picker);
        picker.style.position = 'fixed';
        picker.style.bottom = '80px';
        picker.style.right = '20px';
        picker.style.zIndex = '1000';
        picker.style.display = 'none';
        
        const togglePicker = () => {
            picker.style.display = picker.style.display === 'none' ? 'block' : 'none';
        };
        
        if (emojiBtn) emojiBtn.addEventListener('click', togglePicker);
        if (emojiPickerBtn) emojiPickerBtn.addEventListener('click', togglePicker);
        
        document.addEventListener('click', (e) => {
            if (!picker.contains(e.target) && e.target !== emojiBtn && e.target !== emojiPickerBtn) {
                picker.style.display = 'none';
            }
        });
    }
}

// ============ THEME ============

function toggleTheme() {
    isDarkMode = !isDarkMode;
    if (isDarkMode) {
        document.body.style.background = '#1a1a1a';
        const appContainer = document.querySelector('.app-container');
        if (appContainer) appContainer.style.background = '#1a1a1a';
        if (themeBtn) themeBtn.innerHTML = '<i class="fas fa-sun"></i>';
        localStorage.setItem('theme', 'dark');
    } else {
        document.body.style.background = '';
        const appContainer = document.querySelector('.app-container');
        if (appContainer) appContainer.style.background = '';
        if (themeBtn) themeBtn.innerHTML = '<i class="fas fa-moon"></i>';
        localStorage.setItem('theme', 'light');
    }
}

// ============ UTILITAIRES ============

function playNotificationSound() {
    if (notificationSound) {
        notificationSound.play().catch(e => console.log('Audio non supporté'));
    }
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
        <span>${message}</span>
    `;
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${type === 'success' ? '#00ff88' : type === 'error' ? '#ff3333' : '#00ff88'};
        color: #0a0a0a;
        padding: 12px 24px;
        border-radius: 8px;
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: monospace;
        font-weight: bold;
        animation: slideUp 0.3s ease;
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function updateContactStatus(status) {
    if (chatContactStatus) {
        chatContactStatus.className = `status ${status === 'online' ? 'online' : 'offline'}`;
        chatContactStatus.innerHTML = status === 'online' 
            ? '<span class="status-dot"></span> CONNEXION SÉCURISÉE'
            : '<span class="status-dot offline"></span> HORS LIGNE';
    }
}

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

function scrollToBottom() {
    const container = document.getElementById('messagesContainer');
    if (container) container.scrollTop = container.scrollHeight;
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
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
// ============================================
// MENU MOBILE - SIDEBAR RETRACTABLE
// ============================================

// Éléments du menu mobile
const menuToggle = document.getElementById('menuToggle');
const menuOverlay = document.getElementById('menuOverlay');
const sidebar = document.querySelector('.sidebar');

// Fonction pour ouvrir le menu
function openMobileMenu() {
    if (sidebar) {
        sidebar.classList.add('open');
    }
    if (menuOverlay) {
        menuOverlay.classList.add('active');
    }
    if (menuToggle) {
        menuToggle.innerHTML = '<i class="fas fa-times"></i>';
    }
    document.body.style.overflow = 'hidden';
}

// Fonction pour fermer le menu
function closeMobileMenu() {
    if (sidebar) {
        sidebar.classList.remove('open');
    }
    if (menuOverlay) {
        menuOverlay.classList.remove('active');
    }
    if (menuToggle) {
        menuToggle.innerHTML = '<i class="fas fa-bars"></i>';
    }
    document.body.style.overflow = '';
}

// Toggle menu
function toggleMobileMenu() {
    if (sidebar && sidebar.classList.contains('open')) {
        closeMobileMenu();
    } else {
        openMobileMenu();
    }
}

// Événements du menu mobile
if (menuToggle) {
    menuToggle.addEventListener('click', toggleMobileMenu);
}

if (menuOverlay) {
    menuOverlay.addEventListener('click', closeMobileMenu);
}

// Fermer le menu quand on clique sur une conversation (mobile)
document.addEventListener('click', (e) => {
    const isMobile = window.innerWidth <= 768;
    if (isMobile && sidebar && sidebar.classList.contains('open')) {
        const conversationItem = e.target.closest('.conversation-item');
        const newChatBtn = e.target.closest('#newChatBtn');
        const logoutBtn = e.target.closest('#logoutBtn');
        
        if (conversationItem || newChatBtn || logoutBtn) {
            closeMobileMenu();
        }
    }
});

// Fermer le menu quand la fenêtre est redimensionnée en desktop
window.addEventListener('resize', () => {
    if (window.innerWidth > 768 && sidebar && sidebar.classList.contains('open')) {
        closeMobileMenu();
    }
});

// Indicateur de notification sur le bouton menu (optionnel)
function updateMenuNotification(hasNotification) {
    if (menuToggle) {
        if (hasNotification) {
            menuToggle.classList.add('has-notification');
        } else {
            menuToggle.classList.remove('has-notification');
        }
    }
}

// Appeler cette fonction quand il y a un nouveau message
// Exemple : updateMenuNotification(true);
// ============================================
// SWIPE POUR FERMER LE MENU (MOBILE)
// ============================================

let touchStartX = 0;
let touchEndX = 0;

document.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
});

document.addEventListener('touchend', (e) => {
    touchEndX = e.changedTouches[0].screenX;
    const swipeDistance = touchEndX - touchStartX;
    
    // Si le menu est ouvert et que l'utilisateur swipe vers la gauche
    if (sidebar && sidebar.classList.contains('open') && swipeDistance < -50) {
        closeMobileMenu();
    }
    
    // Si le menu est fermé et que l'utilisateur swipe vers la droite depuis le bord
    if (!sidebar?.classList.contains('open') && touchStartX < 50 && swipeDistance > 50) {
        openMobileMenu();
    }
});
// ============ EXPOSER LES FONCTIONS GLOBALES ============
window.selectAvatar = selectAvatar;
window.closeAvatarModal = closeAvatarModal;
window.closeNewChatModal = closeNewChatModal;

// ============ INITIALISATION FINALE ============
setTimeout(initEmojiPicker, 1000);

// Vérifier la reconnexion automatique
const savedUserId = localStorage.getItem('userId');
const savedUserData = localStorage.getItem('user');
if (savedUserId && savedUserData && !currentUser) {
    currentUser = JSON.parse(savedUserData);
    initApp();
}

console.log('📱 Script chargé et prêt');