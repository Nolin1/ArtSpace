/**
 * Digital Art Gallery - Vanilla JS SPA
 */

// --- 1. STATE MANAGEMENT & API CALLS ---
const RemoteAPI = {
    async fetch(endpoint, action, method = 'GET', body = null) {
        const token = localStorage.getItem('token');
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (body) headers['Content-Type'] = 'application/json';

        let url = `/Virtual_Art_gallery/api/index.php?endpoint=${endpoint}&action=${action}`;
        const options = { method, headers };
        if (body) options.body = JSON.stringify(body);

        try {
            const res = await fetch(url, options);
            return await res.json();
        } catch (e) {
            console.error(`API Error (${endpoint}/${action}):`, e);
            return { success: false, message: 'Network error' };
        }
    }
};

const Store = {
    state: {
        likes: [],
        purchases: [],
        following: []
    },

    init() {
        if (!localStorage.getItem('currentUser')) localStorage.setItem('currentUser', JSON.stringify(null));
        this.syncUserState();
    },
    
    async syncUserState() {
        const user = this.getCurrentUser();
        if (!user) {
            this.state.likes = [];
            this.state.purchases = [];
            this.state.following = [];
            return;
        }
        const likesRes = await RemoteAPI.fetch('likes', `user&userId=${user.id}`);
        if (likesRes.success) this.state.likes = likesRes.data.posts.map(p => p.id.toString());

        const purRes = await RemoteAPI.fetch('purchases', `user&userId=${user.id}`);
        if (purRes.success) this.state.purchases = purRes.data.purchases.map(p => p.postId.toString());

        // We use authorName as identifier in frontend for simplicity right now
        this.state.following = []; // We will check follow status via API instead of local sync for simplicity where needed
    },

    async register(firstname, lastname, email, username, password, passwordConfirm) {
        if (password !== passwordConfirm) return { success: false, message: 'Passwords do not match' };
        const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
        if (!regex.test(password)) return { success: false, message: 'Password must be 8+ chars with uppercase, lowercase, number, and symbol' };
        
        const data = await RemoteAPI.fetch('auth', 'register', 'POST', { firstname, lastname, email, username, password });
        if (data.success) {
            localStorage.setItem('token', data.data.token);
            localStorage.setItem('currentUser', JSON.stringify(data.data.user));
            await this.syncUserState();
            return { success: true };
        }
        return { success: false, message: data.message || 'Registration failed' };
    },
    
    async login(username, password) {
        const data = await RemoteAPI.fetch('auth', 'login', 'POST', { username, password });
        if (data.success) {
            localStorage.setItem('token', data.data.token);
            localStorage.setItem('currentUser', JSON.stringify(data.data.user));
            await this.syncUserState();
            return { success: true };
        }
        return { success: false, message: data.message };
    },
    
    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('currentUser');
        this.state.likes = [];
        this.state.purchases = [];
        this.state.following = [];
    },

    async updateProfile(profileData) {
        const data = await RemoteAPI.fetch('users', 'update', 'POST', profileData);
        if (data.success) {
            localStorage.setItem('currentUser', JSON.stringify(data.data.user));
            return true;
        }
        return false;
    },
    
    getCurrentUser() {
        return JSON.parse(localStorage.getItem('currentUser'));
    },
    
    async toggleFollow(followingId, authorName) {
        const res = await RemoteAPI.fetch('follows', 'toggle', 'POST', { followingId });
        return res.success ? res.data.isFollowing : false;
    },
    
    async checkIsFollowing(followingId) {
        const res = await RemoteAPI.fetch('follows', `check&followingId=${followingId}`);
        return res.success ? res.data.isFollowing : false;
    },

    async toggleLike(postId) {
        const res = await RemoteAPI.fetch('likes', 'toggle', 'POST', { postId });
        if (res.success) {
            const isLiked = res.data.isLiked;
            const strId = postId.toString();
            if (isLiked) {
                if (!this.state.likes.includes(strId)) this.state.likes.push(strId);
            } else {
                this.state.likes = this.state.likes.filter(id => id !== strId);
            }
            return isLiked;
        }
        return false;
    },
    
    isLiked(postId) {
        return this.state.likes.includes(postId.toString());
    },

    async getLikedImages() {
        const user = this.getCurrentUser();
        if (!user) return [];
        const res = await RemoteAPI.fetch('likes', `user&userId=${user.id}`);
        return res.success ? res.data.posts : [];
    },

    async purchase(postId, paymentMethod) {
        const res = await RemoteAPI.fetch('purchases', 'create', 'POST', { postId, paymentMethod });
        if (res.success) {
            this.state.purchases.push(postId.toString());
            return true;
        }
        return false;
    },

    isPurchased(postId) {
        return this.state.purchases.includes(postId.toString());
    }
};

// --- 2. DATA FETCHING (FROM DATABASE) ---
const API = {
    async fetchRandomImages(category = 'all', page = 1, limit = 15) {
        const searchParam = App.currentSearch ? `&search=${encodeURIComponent(App.currentSearch)}` : '';
        const url = `/Virtual_Art_gallery/api/index.php?endpoint=posts&action=all&page=${page}&limit=${limit}&premium=false&category=${encodeURIComponent(category)}${searchParam}`;
        try {
            const res = await fetch(url);
            const data = await res.json();
            return data.success ? data.data.posts : [];
        } catch (e) {
            console.error("Failed to fetch images", e);
            return [];
        }
    },
    
    async fetchImagesByCategory(category, page = 1) {
        return this.fetchRandomImages(category, page, 15);
    },
    
    async fetchPremiumImages(category = 'all', page = 1) {
        const searchParam = App.currentSearch ? `&search=${encodeURIComponent(App.currentSearch)}` : '';
        const url = `/Virtual_Art_gallery/api/index.php?endpoint=posts&action=all&page=${page}&limit=15&premium=true&category=${encodeURIComponent(category)}${searchParam}`;
        try {
            const res = await fetch(url);
            const data = await res.json();
            return data.success ? data.data.posts : [];
        } catch (e) {
            return [];
        }
    }
};

// --- 3. UI COMPONENTS & RENDERING ---
const UI = {
    renderCard(image) {
        const isLiked = Store.isLiked(image.id);
        const user = Store.getCurrentUser();
        const priceDisplay = image.price === 0 ? 'FREE' : `৳${image.price}`;
        const priceClass = image.price === 0 ? 'price-free' : 'price-premium';
        
        return `
            <div class="art-card" data-id="${image.id}" data-title="${encodeURIComponent(image.title || 'Untitled')}" data-url="${image.url}" data-author="${image.author}" data-price="${image.price}" data-description="${encodeURIComponent(image.description || '')}" data-category="${encodeURIComponent(image.category || 'other')}">
                <img src="${image.url}" alt="Art" loading="lazy">
                <div class="art-overlay">
                    <div class="art-overlay-top">
                        <span class="price-badge ${priceClass}">${priceDisplay}</span>
                        <button class="btn-icon like-btn ${isLiked ? 'active' : ''}" data-id="${image.id}">
                            ${isLiked ? '❤️' : '🤍'}
                        </button>
                    </div>
                    <div class="art-author" onclick="Router.navigate('user/' + encodeURIComponent('${image.author}')); event.stopPropagation();" style="cursor: pointer;" title="View Profile">
                        <div class="avatar" style="background-image: url('${image.authorAvatar || '/Virtual_Art_gallery/image/default-avatar.svg'}'); width: 30px; height: 30px;"></div>
                        <span style="font-weight: bold; text-decoration: underline; text-underline-offset: 2px;">${image.author}</span>
                    </div>
                </div>
            </div>
        `;
    },

    updateNavbar() {
        const user = Store.getCurrentUser();
        const authButtons = document.getElementById('auth-buttons');
        const userMenu = document.getElementById('user-menu');
        const profileLink = document.getElementById('nav-profile-link');
        const navAvatar = document.getElementById('nav-avatar');

        if (user) {
            authButtons.style.display = 'none';
            userMenu.style.display = 'flex';
            profileLink.style.display = 'block';
            navAvatar.style.backgroundImage = `url('${user.avatar}')`;
            UI.loadNotifications();
        } else {
            authButtons.style.display = 'flex';
            userMenu.style.display = 'none';
            profileLink.style.display = 'none';
        }
    },

    openModal(id) {
        document.getElementById(id).classList.add('active');
        document.body.style.overflow = 'hidden';
    },

    closeModal(id) {
        document.getElementById(id).classList.remove('active');
        document.body.style.overflow = '';
    },

    closeAllModals() {
        document.querySelectorAll('.modal-overlay').forEach(el => {
            el.classList.remove('active');
        });
        document.body.style.overflow = '';
    },

    async loadNotifications() {
        const token = localStorage.getItem('token');
        if (!token) return;
        
        try {
            const response = await fetch('/Virtual_Art_gallery/api/index.php?endpoint=notifications&action=list', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            
            if (result.success) {
                const notifications = result.data.notifications;
                const unreadCount = result.data.unreadCount;
                
                const badge = document.getElementById('notification-badge');
                if (badge) {
                    if (unreadCount > 0) {
                        badge.textContent = unreadCount;
                        badge.style.display = 'block';
                    } else {
                        badge.style.display = 'none';
                    }
                }
                
                const listEl = document.getElementById('notification-list');
                if (listEl) {
                    if (notifications.length === 0) {
                        listEl.innerHTML = '<div class="notification-empty">No previous or new notification</div>';
                    } else {
                        listEl.innerHTML = notifications.map(n => `
                            <div class="notification-item ${n.isRead ? '' : 'unread'}" data-id="${n.id}">
                                <div class="notification-avatar" style="background-image: url('${n.actorAvatar}')"></div>
                                <div class="notification-content">
                                    <span class="actor">${n.actorName}</span> ${n.message}
                                    <div class="notification-time">${new Date(n.createdAt).toLocaleString()}</div>
                                </div>
                            </div>
                        `).join('');
                    }
                }
            }
        } catch (e) {
            console.error('Failed to load notifications', e);
        }
    },
    
    async markNotificationsRead() {
        const token = localStorage.getItem('token');
        if (!token) return;
        
        try {
            await fetch('/Virtual_Art_gallery/api/index.php?endpoint=notifications&action=mark_read', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            // Update UI locally
            const badge = document.getElementById('notification-badge');
            if (badge) badge.style.display = 'none';
            document.querySelectorAll('.notification-item.unread').forEach(el => el.classList.remove('unread'));
        } catch (e) {
            console.error('Failed to mark notifications read', e);
        }
    }
};

// --- 4. VIEWS ---
const Views = {
    async renderHome() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <section class="hero">
                <h1>CREATE ART FOR YOU<br><span class="highlight">AND MORE</span></h1>
                <p>Discover breathtaking digital art, sketches, and 3D sculptures from top creators worldwide. Join the community to collect and share your passion.</p>
                
                <div class="search-bar-container">
                    <input type="text" class="hero-search" id="hero-search" placeholder="Search for art, categories, or artists..." onkeypress="if(event.key === 'Enter') { App.currentSearch = this.value; Router.navigate('gallery'); }">
                    <button class="btn btn-primary" id="search-btn" onclick="App.currentSearch = document.getElementById('hero-search').value; Router.navigate('gallery')">Search</button>
                </div>
            </section>
            
            <section class="categories-preview" id="categories">
                <h2 class="section-title">Explore Categories</h2>
                <div class="slider-container">
                    <button class="slider-btn left-btn" onclick="document.getElementById('cat-grid').scrollBy({left: -330, behavior: 'smooth'})">&lt;</button>
                    <div class="categories-grid" id="cat-grid">
                        ${['Sketch', 'Paint Art', 'Vector Art', '3D Art', 'Texture', 'Drawing', 'Sculpture', 'Abstract'].map(cat => {
                            const catParam = cat.toLowerCase().replace(' art', '');
                            return `
                            <div class="category-card" style="background-image: url('https://picsum.photos/seed/${cat.replace(' ', '')}/400/600')" onclick="Router.navigate('gallery/${encodeURIComponent(catParam)}')">
                                <span class="cat-title">${cat}</span>
                            </div>
                        `}).join('')}
                    </div>
                    <button class="slider-btn right-btn" onclick="document.getElementById('cat-grid').scrollBy({left: 330, behavior: 'smooth'})">&gt;</button>
                </div>
            </section>
        `;
    },

    async renderAbout() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <section class="about-section" style="padding: 100px 5%; text-align: center; min-height: 70vh;">
                <h1 style="font-size: 3rem; margin-bottom: 20px;">About <span class="highlight">ArtSpace</span></h1>
                <p style="font-size: 1.2rem; color: var(--text-muted); max-width: 800px; margin: 0 auto; line-height: 1.8;">
                    ArtSpace is a premier digital art gallery designed to connect passionate artists with enthusiastic collectors. 
                    We believe that art should be accessible, beautiful, and inspiring. Our platform offers a seamless experience 
                    for discovering new styles, from traditional sketches and paintings to modern 3D sculptures and abstract vector art.
                    Join our community today to collect, share, and find the perfect artwork that speaks to you.
                </p>
                <div style="margin-top: 40px;">
                    <button class="btn btn-primary" onclick="Router.navigate('gallery')">Browse Our Collection</button>
                </div>
            </section>
        `;
    },

    async renderGallery(categoryParam) {
        const root = document.getElementById('app-root');
        const initialCategory = categoryParam || 'all';
        
        root.innerHTML = `
            <div class="gallery-container">
                <div class="gallery-filters" id="gallery-filters">
                    <button class="filter-btn ${initialCategory === 'all' ? 'active' : ''}" data-category="all">All</button>
                    <button class="filter-btn ${initialCategory === 'free' ? 'active' : ''}" data-category="free">Free Art</button>
                    <button class="filter-btn ${initialCategory === 'sketch' ? 'active' : ''}" data-category="sketch">Sketch</button>
                    <button class="filter-btn ${initialCategory === 'paint' ? 'active' : ''}" data-category="paint">Paint Art</button>
                    <button class="filter-btn ${initialCategory === '3d' ? 'active' : ''}" data-category="3d">3D Art</button>
                    <button class="filter-btn ${initialCategory === 'texture' ? 'active' : ''}" data-category="texture">Texture</button>
                </div>
                <div class="masonry-grid" id="gallery-grid">
                    <!-- Images will be loaded here -->
                </div>
                <div class="loader-container" id="gallery-loader">
                    <div class="loader"></div>
                </div>
            </div>
        `;

        App.galleryPage = 1;
        App.isLoading = false;
        App.currentView = 'gallery';
        App.currentCategory = initialCategory;
        await App.loadGalleryImages();
        
        // Setup Infinite Scroll
        window.addEventListener('scroll', App.handleInfiniteScroll);

        // Setup gallery filter click events
        document.getElementById('gallery-filters').addEventListener('click', async (e) => {
            if (e.target.classList.contains('filter-btn')) {
                document.querySelectorAll('#gallery-filters .filter-btn').forEach(btn => btn.classList.remove('active'));
                e.target.classList.add('active');
                App.currentCategory = e.target.dataset.category;
                App.currentSearch = ''; // Clear search when changing category filter
                App.galleryPage = 1;
                document.getElementById('gallery-grid').innerHTML = '';
                await App.loadGalleryImages();
            }
        });
    },

    async renderPremium() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <div class="gallery-container">
                <h2 class="section-title" style="margin-bottom: 20px;">Premium <span class="highlight">Collection</span></h2>
                <p style="text-align: center; color: var(--text-muted); margin-bottom: 30px;">Exclusive high-quality artworks available for purchase and commercial use.</p>
                <div class="gallery-filters" id="premium-filters">
                    <button class="filter-btn active" data-category="all">All Premium</button>
                    <button class="filter-btn" data-category="sketch">Sketch</button>
                    <button class="filter-btn" data-category="paint">Paint Art</button>
                    <button class="filter-btn" data-category="3d">3D Art</button>
                    <button class="filter-btn" data-category="texture">Texture</button>
                </div>
                <div class="masonry-grid" id="gallery-grid">
                    <!-- Premium images will be loaded here -->
                </div>
                <div class="loader-container" id="gallery-loader">
                    <div class="loader"></div>
                </div>
            </div>
        `;

        App.galleryPage = 1;
        App.isLoading = false;
        App.currentView = 'premium';
        App.currentCategory = 'all';
        await App.loadGalleryImages();
        
        // Setup Infinite Scroll
        window.addEventListener('scroll', App.handleInfiniteScroll);
        
        // Setup premium filter click events
        document.getElementById('premium-filters').addEventListener('click', async (e) => {
            if (e.target.classList.contains('filter-btn')) {
                document.querySelectorAll('#premium-filters .filter-btn').forEach(btn => btn.classList.remove('active'));
                e.target.classList.add('active');
                App.currentCategory = e.target.dataset.category;
                App.currentSearch = ''; // Clear search when changing category filter
                App.galleryPage = 1;
                document.getElementById('gallery-grid').innerHTML = '';
                await App.loadGalleryImages();
            }
        });
    },

    async renderProfile() {
        const user = Store.getCurrentUser();
        if (!user) {
            Router.navigate('home');
            UI.openModal('login-modal');
            return;
        }

        const root = document.getElementById('app-root');
        
        // Fetch real data from database via API
        let profileData = user;
        let userPosts = [];
        
        try {
            const token = localStorage.getItem('token');
            if (token) {
                // Fetch profile data
                const profileResponse = await fetch(`/Virtual_Art_gallery/api/index.php?endpoint=users&action=profile&userId=${user.id}`, {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                const profileResult = await profileResponse.json();
                if (profileResult.success) {
                    profileData = profileResult.data.user;
                }
                
                // Fetch user's posts from database
                const postsResponse = await fetch(`/Virtual_Art_gallery/api/index.php?endpoint=posts&action=user&userId=${user.id}`, {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                const postsResult = await postsResponse.json();
                if (postsResult.success && postsResult.data.posts) {
                    userPosts = postsResult.data.posts;
                }
            }
        } catch (e) {
            console.log('Using local user data:', e);
            userPosts = Store.getUserPosts();
        }

        const likedImages = await Store.getLikedImages();
        
        root.innerHTML = `
            <div class="profile-header">
                <div class="profile-avatar" style="background-image: url('${profileData.avatar}')"></div>
                <div class="profile-info" style="flex: 1;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                        <div>
                            <h1>${profileData.username}</h1>
                            ${profileData.email ? `<p style="color: var(--primary-green); margin-bottom: 10px; font-weight: 500;">${profileData.email}</p>` : ''}
                        </div>
                        <button class="btn btn-outline" id="btn-edit-profile">Edit Profile</button>
                    </div>
                    <p class="profile-bio">${profileData.bio}</p>
                    <div class="profile-stats">
                        <div class="stat-item">
                            <span class="stat-value">${profileData.followers || 0}</span>
                            <span class="stat-label">Followers</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">${profileData.following || 0}</span>
                            <span class="stat-label">Following</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">${profileData.posts || userPosts.length}</span>
                            <span class="stat-label">Posts</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">${profileData.likes || 0}</span>
                            <span class="stat-label">Likes</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">${profileData.downloads || 0}</span>
                            <span class="stat-label">Downloads</span>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="gallery-container">
                <div class="profile-tabs" id="profile-tabs">
                    <button class="tab-btn active" data-tab="posts">Posts (${profileData.posts || userPosts.length})</button>
                    <button class="tab-btn" data-tab="liked">Liked (${likedImages.length})</button>
                </div>

                <!-- Posts Tab -->
                <div id="posts-tab" class="tab-content active">
                    <div class="masonry-grid" id="posts-grid">
                        ${userPosts.length > 0 
                            ? userPosts.map(post => {
                                const priceDisplay = post.price === 0 ? 'FREE' : `৳${post.price}`;
                                const priceClass = post.price === 0 ? 'price-free' : 'price-premium';
                                const isLiked = Store.isLiked(post.id);
                                return `
                                <div class="art-card" data-id="${post.id}" data-title="${encodeURIComponent(post.title || 'Untitled')}" data-url="${post.url}" data-author="${user.username}" data-price="${post.price}" data-description="${encodeURIComponent(post.description || '')}" data-category="${encodeURIComponent(post.category || 'other')}">
                                    <img src="${post.url}" alt="${post.title}" loading="lazy">
                                    <div class="art-overlay">
                                        <div class="art-overlay-top">
                                            <span class="price-badge ${priceClass}">${priceDisplay}</span>
                                            <button class="btn-icon like-btn ${isLiked ? 'active' : ''}" data-id="${post.id}">
                                                ${isLiked ? '❤️' : '🤍'}
                                            </button>
                                        </div>
                                        <div class="art-author" style="cursor: pointer;" title="Your Profile">
                                            <div class="avatar" style="background-image: url('${user.avatar}'); width: 30px; height: 30px;"></div>
                                            <span>${user.username}</span>
                                        </div>
                                    </div>
                                </div>
                            `;}).join('') 
                            : '<div class="empty-state"><p>You haven\'t uploaded any posts yet. Click "Upload" to share your art!</p></div>'}
                    </div>
                </div>

                <!-- Liked Tab -->
                <div id="liked-tab" class="tab-content">
                    <div class="masonry-grid" id="liked-grid">
                        ${likedImages.length > 0 
                            ? likedImages.map(img => UI.renderCard(img)).join('') 
                            : '<div class="empty-state"><p>No liked artworks yet. Explore the gallery and like some art!</p></div>'}
                    </div>
                </div>
            </div>
        `;

        // Tab switching logic
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                
                e.target.classList.add('active');
                const tabName = e.target.dataset.tab;
                document.getElementById(`${tabName}-tab`).classList.add('active');
            });
        });
    },

    async renderUser(authorName) {
        const currentUser = Store.getCurrentUser();
        if (currentUser && currentUser.username === authorName) {
            Router.navigate('profile');
            return;
        }
        
        const root = document.getElementById('app-root');
        
        // Fetch author's real data from database
        try {
            // Get user profile by username
            const profileRes = await fetch(`/Virtual_Art_gallery/api/index.php?endpoint=users&action=profile_by_username&username=${encodeURIComponent(authorName)}`);
            const profileData = await profileRes.json();
            
            if (!profileData.success) {
                root.innerHTML = `<div class="gallery-container"><h2>User not found</h2><button class="btn btn-primary" onclick="history.back()">Go Back</button></div>`;
                return;
            }
            
            const authorData = profileData.data.user;
            const authorAvatar = authorData.avatar || '/Virtual_Art_gallery/image/default-avatar.svg';

            const isFollowing = Store.getCurrentUser() ? await Store.checkIsFollowing(authorData.id) : false;
            
            root.innerHTML = `
                <div class="profile-header">
                    <div class="profile-avatar" style="background-image: url('${authorAvatar}')"></div>
                    <div class="profile-info" style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                            <div>
                                <h1>${authorData.username}</h1>
                                <div class="profile-stats" style="margin-top: 5px;">
                                    <span><strong>${authorData.followers}</strong> Followers</span>
                                    <span><strong>${authorData.posts}</strong> Artworks</span>
                                    <span><strong>${authorData.likes}</strong> Total Likes</span>
                                </div>
                            </div>
                            <button class="btn ${isFollowing ? 'btn-outline' : 'btn-primary'}" id="btn-follow" data-id="${authorData.id}">
                                ${isFollowing ? 'Unfollow' : 'Follow'}
                            </button>
                        </div>
                        <p class="profile-bio" style="margin-top: 15px; color: var(--text-color);">${authorData.bio || 'Digital Artist & Creator'}</p>
                    </div>
                </div>
                
                <div class="gallery-container">
                    <h2 class="section-title">Artworks by ${authorData.username}</h2>
                    <div class="masonry-grid" id="user-gallery-grid">
                        <div class="loader"></div>
                    </div>
                </div>
            `;
            
            // Fetch posts for this user
            const grid = document.getElementById('user-gallery-grid');
            const postsRes = await fetch(`/Virtual_Art_gallery/api/index.php?endpoint=posts&action=user&userId=${authorData.id}`);
            const postsData = await postsRes.json();
            
            if (postsData.success && postsData.data.posts.length > 0) {
                const userImages = postsData.data.posts.map(p => ({
                    ...p,
                    author: authorData.username,
                    authorAvatar: authorAvatar
                }));
                grid.innerHTML = userImages.map(img => UI.renderCard(img)).join('');
            } else {
                grid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">No artworks found.</p>';
            }
            
        } catch (e) {
            console.log('Error loading author profile', e);
        }
    },

    renderLogin() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <div class="login-page-wrapper">
                <div class="login-page-card glass-panel">
                    <div class="login-page-header">
                        <div class="login-page-logo">Art<span class="highlight">Space</span></div>
                        <h1>Welcome Back</h1>
                        <p>Sign in to purchase and collect premium artwork</p>
                    </div>
                    <form id="login-page-form">
                        <div class="form-group">
                            <label>Username</label>
                            <input type="text" id="lp-username" placeholder="Enter your username" required autocomplete="username">
                        </div>
                        <div class="form-group">
                            <label>Password</label>
                            <input type="password" id="lp-password" placeholder="Enter your password" required autocomplete="current-password">
                        </div>
                        <div class="error-msg" id="lp-error"></div>
                        <button type="submit" class="btn btn-primary w-100" id="lp-submit-btn">Login</button>
                    </form>
                    <p class="login-page-register-link">
                        Don't have an account?
                        <a href="#" id="lp-to-register">Register here</a>
                    </p>
                    <button class="btn btn-outline" style="width:100%; margin-top:10px;" onclick="history.back()">← Go Back</button>
                </div>
            </div>
        `;

        document.getElementById('login-page-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('lp-username').value;
            const password = document.getElementById('lp-password').value;
            const btn = document.getElementById('lp-submit-btn');
            const errorEl = document.getElementById('lp-error');

            btn.textContent = 'Logging in...';
            btn.disabled = true;

            const res = await Store.login(username, password);

            btn.textContent = 'Login';
            btn.disabled = false;

            if (res.success) {
                UI.updateNavbar();
                // Redirect to premium after successful login
                Router.navigate('premium');
            } else {
                errorEl.textContent = res.message || 'Login failed. Please try again.';
            }
        });

        document.getElementById('lp-to-register').addEventListener('click', (e) => {
            e.preventDefault();
            Router.navigate('register');
        });
    },

    renderRegister() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <div class="login-page-wrapper">
                <div class="login-page-card glass-panel">
                    <div class="login-page-header">
                        <div class="login-page-logo">Art<span class="highlight">Space</span></div>
                        <h1>Join the Community</h1>
                        <p>Create an account to buy and collect premium artwork</p>
                    </div>
                    <form id="register-page-form">
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group">
                                <label>First Name</label>
                                <input type="text" id="rp-firstname" placeholder="First name" required>
                            </div>
                            <div class="form-group">
                                <label>Last Name</label>
                                <input type="text" id="rp-lastname" placeholder="Last name" required>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Email</label>
                            <input type="email" id="rp-email" placeholder="your@email.com" required>
                        </div>
                        <div class="form-group">
                            <label>Username</label>
                            <input type="text" id="rp-username" placeholder="Choose a username" required>
                        </div>
                        <div class="form-group">
                            <label>Password</label>
                            <input type="password" id="rp-password" placeholder="Min 8 chars, uppercase, number, symbol" required>
                        </div>
                        <div class="form-group">
                            <label>Confirm Password</label>
                            <input type="password" id="rp-password-confirm" placeholder="Repeat your password" required>
                        </div>
                        <div class="error-msg" id="rp-error"></div>
                        <button type="submit" class="btn btn-primary w-100" id="rp-submit-btn">Create Account</button>
                    </form>
                    <p class="login-page-register-link">
                        Already have an account?
                        <a href="#" id="rp-to-login">Login here</a>
                    </p>
                </div>
            </div>
        `;

        document.getElementById('register-page-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const firstname = document.getElementById('rp-firstname').value;
            const lastname  = document.getElementById('rp-lastname').value;
            const email     = document.getElementById('rp-email').value;
            const username  = document.getElementById('rp-username').value;
            const pass      = document.getElementById('rp-password').value;
            const passConf  = document.getElementById('rp-password-confirm').value;
            const btn       = document.getElementById('rp-submit-btn');
            const errorEl   = document.getElementById('rp-error');

            btn.textContent = 'Creating account...';
            btn.disabled = true;

            const res = await Store.register(firstname, lastname, email, username, pass, passConf);

            btn.textContent = 'Create Account';
            btn.disabled = false;

            if (res.success) {
                UI.updateNavbar();
                Router.navigate('premium');
            } else {
                errorEl.textContent = res.message || 'Registration failed. Please try again.';
            }
        });

        document.getElementById('rp-to-login').addEventListener('click', (e) => {
            e.preventDefault();
            Router.navigate('login');
        });
    }
};

// --- 5. ROUTER ---
const Router = {
    routes: {
        'home': Views.renderHome,
        'about': Views.renderAbout,
        'gallery': Views.renderGallery,
        'premium': Views.renderPremium,
        'profile': Views.renderProfile,
        'login': Views.renderLogin,
        'register': Views.renderRegister
    },

    navigate(route) {
        window.removeEventListener('scroll', App.handleInfiniteScroll); // Clean up scroll listeners
        
        const hash = route || 'home';
        const parts = hash.split('/');
        const path = parts[0];
        
        if (this.routes[path] || path === 'user') {
            // Update active nav link
            document.querySelectorAll('.nav-link').forEach(link => {
                link.classList.toggle('active', link.dataset.target === path);
            });
            
            if (path === 'user' && parts[1]) {
                Views.renderUser(decodeURIComponent(parts[1]));
            } else if (this.routes[path]) {
                this.routes[path](parts[1] ? decodeURIComponent(parts[1]) : undefined);
            }
            window.location.hash = hash;
            window.scrollTo(0,0);
        }
    },

    init() {
        const hash = window.location.hash.replace('#', '') || 'home';
        this.navigate(hash);
        
        window.addEventListener('hashchange', () => {
            const newHash = window.location.hash.replace('#', '') || 'home';
            this.navigate(newHash);
        });
    }
};

// --- 6. APP LOGIC & EVENTS ---
const App = {
    galleryPage: 1,
    isLoading: false,
    currentDetailImage: null,
    currentView: 'gallery',
    currentCategory: 'all',
    currentSearch: '',

    async loadGalleryImages() {
        if (this.isLoading) return;
        this.isLoading = true;
        
        const grid = document.getElementById('gallery-grid');
        const loader = document.getElementById('gallery-loader');
        if (!grid) return;

        loader.style.display = 'flex';
        
        let images = [];
        if (this.currentView === 'premium') {
            images = await API.fetchPremiumImages(this.currentCategory, this.galleryPage);
        } else if (this.currentView === 'gallery') {
            // "free" is handled locally as price=0, but we can't filter by category="free" in backend if it expects real categories.
            // Wait, the backend doesn't know 'free' as a category, it knows 'sketch', 'paint', etc.
            // If the user clicked "Free", App.currentCategory is 'free'. Let's fetch all and filter client side for now.
            if (this.currentCategory === 'free') {
                const allImgs = await API.fetchRandomImages('all', this.galleryPage);
                images = allImgs.filter(img => img.price === 0);
            } else {
                images = await API.fetchImagesByCategory(this.currentCategory, this.galleryPage);
            }
        } else {
            images = await API.fetchRandomImages('all', this.galleryPage);
        }
        
        const html = images.map(img => UI.renderCard(img)).join('');
        
        grid.insertAdjacentHTML('beforeend', html);
        
        this.galleryPage++;
        this.isLoading = false;
        loader.style.display = 'none';
    },

    handleInfiniteScroll() {
        const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
        if (scrollTop + clientHeight >= scrollHeight - 50) {
            App.loadGalleryImages();
        }
    },

    initEvents() {
        // Navbar links
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                Router.navigate(e.target.dataset.target);
            });
        });

        // Nav Avatar click
        document.getElementById('nav-avatar').addEventListener('click', () => {
            Router.navigate('profile');
        });

        // Notifications Toggle
        const btnNotification = document.getElementById('btn-notification');
        const dropdownNotification = document.getElementById('notification-dropdown');
        if (btnNotification) {
            btnNotification.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdownNotification.classList.toggle('active');
                if (dropdownNotification.classList.contains('active')) {
                    UI.markNotificationsRead();
                }
            });
        }
        
        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (dropdownNotification && dropdownNotification.classList.contains('active') && !e.target.closest('#nav-notification')) {
                dropdownNotification.classList.remove('active');
            }
        });

        // Modals close buttons
        document.querySelectorAll('.close-btn, .modal-overlay').forEach(el => {
            el.addEventListener('click', (e) => {
                if (e.target === el) UI.closeAllModals();
            });
        });

        // Auth Buttons
        document.getElementById('btn-login').addEventListener('click', () => UI.openModal('login-modal'));
        document.getElementById('btn-register').addEventListener('click', () => UI.openModal('register-modal'));
        document.getElementById('btn-logout').addEventListener('click', () => {
            Store.logout();
            UI.updateNavbar();
            Router.navigate('home');
        });

        // "Register" link inside login modal — switch to register modal
        document.getElementById('login-to-register').addEventListener('click', (e) => {
            e.preventDefault();
            UI.closeModal('login-modal');
            UI.openModal('register-modal');
        });

        // Upload
        document.getElementById('btn-upload').addEventListener('click', () => UI.openModal('upload-modal'));
        
        // Toggle price input visibility based on availability selection
        document.querySelectorAll('input[name="availability"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                const priceGroup = document.getElementById('price-group');
                const priceInput = document.getElementById('upload-price');
                if (e.target.value === 'premium') {
                    priceGroup.style.display = 'block';
                    priceInput.required = true;
                } else {
                    priceGroup.style.display = 'none';
                    priceInput.required = false;
                }
            });
        });
        
        document.getElementById('upload-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fileInput = document.getElementById('upload-file');
            const file = fileInput.files[0];
            const title = document.getElementById('upload-title').value;
            const description = document.getElementById('upload-description').value;
            const category = document.getElementById('upload-category').value;
            const availability = document.querySelector('input[name="availability"]:checked').value;
            const price = availability === 'premium' ? parseInt(document.getElementById('upload-price').value) : 0;
            
            // Validation
            if (!file) {
                document.getElementById('upload-error').textContent = 'Please select a file';
                return;
            }
            
            if (!file.type.startsWith('image/')) {
                document.getElementById('upload-error').textContent = 'Please select an image file';
                return;
            }
            
            if (file.size > 5 * 1024 * 1024) { // 5MB
                document.getElementById('upload-error').textContent = 'File size must be less than 5MB';
                return;
            }
            
            if (availability === 'premium' && (!document.getElementById('upload-price').value || price < 1)) {
                document.getElementById('upload-error').textContent = 'Please enter a valid price for premium art';
                return;
            }
            
            // Convert file to base64
            const reader = new FileReader();
            reader.onload = (event) => {
                const base64 = event.target.result;
                
                // Send to backend
                uploadArtwork(title, description, category, base64, availability === 'premium', price);
            };
            reader.readAsDataURL(file);
        });
        
        async function uploadArtwork(title, description, category, imageBase64, isPremium, price) {
            const user = Store.getCurrentUser();
            if (!user) {
                UI.openModal('login-modal');
                return;
            }
            
            const token = localStorage.getItem('token');
            
            try {
                const response = await fetch('/Virtual_Art_gallery/api/index.php?endpoint=posts&action=create', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        title: title,
                        description: description,
                        category: category,
                        imageBase64: imageBase64,
                        isPremium: isPremium,
                        price: price
                    })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    alert('Upload successful! Your art has been added to the gallery.');
                    UI.closeModal('upload-modal');
                    document.getElementById('upload-form').reset();
                    document.getElementById('upload-error').textContent = '';
                    document.getElementById('price-group').style.display = 'none';
                    document.querySelector('input[name="availability"][value="free"]').checked = true;
                } else {
                    document.getElementById('upload-error').textContent = data.message || 'Upload failed';
                }
            } catch (error) {
                console.error('Upload error:', error);
                document.getElementById('upload-error').textContent = 'Upload failed. Please try again.';
            }
        }

        // Login Form
        document.getElementById('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const user = document.getElementById('login-username').value;
            const pass = document.getElementById('login-password').value;
            
            // Show loading state
            const btn = e.target.querySelector('button[type="submit"]');
            const originalText = btn.textContent;
            btn.textContent = 'Logging in...';
            btn.disabled = true;
            
            const res = await Store.login(user, pass);
            
            btn.textContent = originalText;
            btn.disabled = false;
            
            if (res.success) {
                UI.closeModal('login-modal');
                UI.updateNavbar();
                document.getElementById('login-form').reset();
                document.getElementById('login-error').textContent = '';
            } else {
                document.getElementById('login-error').textContent = res.message;
            }
        });

        // Register Form
        document.getElementById('register-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const firstname = document.getElementById('reg-firstname').value;
            const lastname = document.getElementById('reg-lastname').value;
            const email = document.getElementById('reg-email').value;
            const user = document.getElementById('reg-username').value;
            const pass = document.getElementById('reg-password').value;
            const passConfirm = document.getElementById('reg-password-confirm').value;
            
            // Show loading state
            const btn = e.target.querySelector('button[type="submit"]');
            const originalText = btn.textContent;
            btn.textContent = 'Creating account...';
            btn.disabled = true;
            
            const res = await Store.register(firstname, lastname, email, user, pass, passConfirm);
            
            btn.textContent = originalText;
            btn.disabled = false;
            
            if (res.success) {
                UI.closeModal('register-modal');
                UI.updateNavbar();
                document.getElementById('register-form').reset();
                document.getElementById('reg-error').textContent = '';
            } else {
                document.getElementById('reg-error').textContent = res.message;
            }
        });

        // Edit Profile Form
        document.getElementById('edit-profile-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('edit-username').value;
            const email = document.getElementById('edit-email').value;
            const avatarUrl = document.getElementById('edit-avatar').value;
            const bio = document.getElementById('edit-bio').value;
            
            const data = { username, email, bio };
            if (avatarUrl) data.avatar = avatarUrl;
            
            Store.updateProfile(data).then(success => {
                if(success) {
                    UI.closeModal('edit-profile-modal');
                    UI.updateNavbar();
                    if (window.location.hash === '#profile') {
                        Views.renderProfile();
                    }
                }
            });
        });

        // Payment Method Switcher
        document.body.addEventListener('change', (e) => {
            if (e.target.classList.contains('payment-method-radio')) {
                const method = e.target.value;
                
                // Hide all payment method forms
                document.querySelectorAll('.payment-method-form').forEach(form => {
                    form.classList.remove('active');
                });
                
                // Show selected payment method form
                const selectedForm = document.getElementById(`${method}-method`);
                if (selectedForm) {
                    selectedForm.classList.add('active');
                }
            }
        });

        // Payment Form
        document.getElementById('payment-form').addEventListener('submit', (e) => {
            e.preventDefault();
            
            // Get selected payment method
            const paymentMethod = document.querySelector('input[name="payment-method"]:checked').value;
            const frameMethod = document.querySelector('input[name="frame-method"]:checked').value;
            // Simulation bypass for presentation - no validation required            
            // Simulate processing payment
            const btn = document.getElementById('confirm-purchase-btn');
            const originalText = btn.textContent;
            btn.textContent = 'Processing...';
            btn.disabled = true;

            setTimeout(() => {
                // Dummy bypass: just record purchase locally without DB transaction
                Store.state.purchases.push(App.currentDetailImage.id.toString());
                UI.closeModal('checkout-modal');
                
                const methodNames = {
                    card: 'Card',
                    bikash: 'Bikash',
                    rocket: 'Rocket',
                    nagad: 'Nagad'
                };
                
                const frameNames = {
                    none: 'no frame',
                    frame1: 'Modern frame',
                    frame2: 'Classic frame',
                    frame3: 'Vintage frame',
                    frame4: 'Minimal frame'
                };
                
                alert(`Payment successful via ${methodNames[paymentMethod]}! You have selected ${frameNames[frameMethod]}. You can now download the premium artwork.`);
                
                // Re-open detail to show download button
                App.openDetailModal(App.currentDetailImage);
                
                // Reset form and button
                document.getElementById('payment-form').reset();
                document.querySelectorAll('.payment-method-form').forEach(form => form.classList.remove('active'));
                document.getElementById('card-method').classList.add('active');
                btn.textContent = originalText;
                btn.disabled = false;
            }, 1500); // Simulate network delay
        });

        // Global Event Delegation for Dynamic Elements (Cards, Likes, Buy)
        document.body.addEventListener('click', async (e) => {
            // Follow Button
            if (e.target.id === 'btn-follow') {
                if (!Store.getCurrentUser()) {
                    UI.openModal('login-modal');
                    return;
                }
                const authorId = e.target.dataset.id;
                if (!authorId) return;
                const isFollowing = await Store.toggleFollow(authorId);
                e.target.textContent = isFollowing ? 'Unfollow' : 'Follow';
                e.target.className = isFollowing ? 'btn btn-outline' : 'btn btn-primary';
                
                // Preserve inline styles if they exist (for detail modal)
                if (e.target.style.padding) {
                    e.target.style.padding = '4px 12px';
                    e.target.style.fontSize = '0.8rem';
                    e.target.style.height = '30px';
                }
                return;
            }

            // Edit Profile Button
            if (e.target.id === 'btn-edit-profile') {
                const user = Store.getCurrentUser();
                if (user) {
                    document.getElementById('edit-username').value = user.username || '';
                    document.getElementById('edit-email').value = user.email || '';
                    document.getElementById('edit-avatar').value = user.avatar || '';
                    document.getElementById('edit-bio').value = user.bio || '';
                    UI.openModal('edit-profile-modal');
                }
                return;
            }

            // Like Button
            if (e.target.closest('.like-btn')) {
                e.stopPropagation();
                if (!Store.getCurrentUser()) {
                    UI.openModal('login-modal');
                    return;
                }
                const btn = e.target.closest('.like-btn');
                const id = btn.dataset.id;
                const isLiked = Store.toggleLike(id);
                btn.classList.toggle('active', isLiked);
                btn.textContent = isLiked ? '❤️' : '🤍';
                
                // If on profile page, re-render to update list
                if (window.location.hash === '#profile') {
                    Views.renderProfile();
                }
                return;
            }

            // Image Card Click (Open Detail)
            if (e.target.closest('.art-card')) {
                const card = e.target.closest('.art-card');
                App.openDetailModal(card.dataset);
                return;
            }

            // Buy / Download Button
            if (e.target.id === 'action-buy-btn') {
                if (!Store.getCurrentUser()) {
                    // Not logged in — navigate to full login page
                    UI.closeAllModals();
                    Router.navigate('login');
                    return;
                }
                // Open checkout
                UI.closeModal('detail-modal');
                document.getElementById('checkout-img').src = App.currentDetailImage.url;
                document.getElementById('checkout-price').textContent = `৳${App.currentDetailImage.price}`;
                UI.openModal('checkout-modal');
                return;
            }

            if (e.target.id === 'action-download-btn') {
                if (!Store.getCurrentUser()) {
                    UI.openModal('login-modal');
                    return;
                }
                alert('Simulating high-resolution download!');
                return;
            }
        });
    },

    async openDetailModal(imageObj) {
        this.currentDetailImage = imageObj;
        
        document.getElementById('detail-img').src = imageObj.url;
        document.getElementById('detail-title').textContent = imageObj.title ? decodeURIComponent(imageObj.title) : 'Untitled';
        // Follow Button
        const followBtn = document.getElementById('btn-follow');
        const currentUser = Store.getCurrentUser();
        if (currentUser && currentUser.username === imageObj.author) {
            followBtn.style.display = 'none';
        } else {
            followBtn.style.display = 'inline-block';
            followBtn.textContent = '...';
            followBtn.className = 'btn btn-primary';
            fetch(`/Virtual_Art_gallery/api/index.php?endpoint=users&action=profile_by_username&username=${encodeURIComponent(imageObj.author)}`)
                .then(r => r.json())
                .then(async data => {
                    if (data.success) {
                        const authorId = data.data.user.id;
                        followBtn.dataset.id = authorId;
                        if (currentUser) {
                            const isFollowing = await Store.checkIsFollowing(authorId);
                            followBtn.textContent = isFollowing ? 'Unfollow' : 'Follow';
                            followBtn.className = isFollowing ? 'btn btn-outline' : 'btn btn-primary';
                        } else {
                            followBtn.textContent = 'Follow';
                            followBtn.className = 'btn btn-primary';
                        }
                    } else {
                        followBtn.style.display = 'none';
                    }
                }).catch(() => followBtn.style.display = 'none');
        }
        
        // Remove individual onclicks, we now use the wrapper link
        const authorLink = document.getElementById('detail-author-link');
        authorLink.onclick = () => { UI.closeModal('detail-modal'); Router.navigate(`user/${encodeURIComponent(imageObj.author)}`); };
        
        const authorNameEl = document.getElementById('detail-author-name');
        authorNameEl.textContent = imageObj.author;
        
        const authorAvatarEl = document.getElementById('detail-author-avatar');
        authorAvatarEl.style.backgroundImage = `url('${imageObj.authorAvatar || '/Virtual_Art_gallery/image/default-avatar.svg'}')`;
        authorAvatarEl.style.cursor = 'pointer';
        authorAvatarEl.title = 'View Profile';
        authorAvatarEl.onclick = () => { UI.closeModal('detail-modal'); Router.navigate(`user/${encodeURIComponent(imageObj.author)}`); };
        
        const likeBtn = document.getElementById('detail-like-btn');
        likeBtn.dataset.id = imageObj.id;
        const isLiked = Store.isLiked(imageObj.id);
        likeBtn.classList.toggle('active', isLiked);
        likeBtn.textContent = isLiked ? '❤️' : '🤍';

        document.getElementById('detail-description').textContent = imageObj.description ? decodeURIComponent(imageObj.description) : 'No description provided.';
        document.getElementById('detail-category').textContent = imageObj.category ? decodeURIComponent(imageObj.category) : 'Other';

        // Actions (Buy / Download)
        const actionContainer = document.getElementById('detail-action-container');
        const price = parseInt(imageObj.price);

        if (price > 0 && !Store.isPurchased(imageObj.id)) {
            actionContainer.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; width: 100%;">
                    <span style="font-size: 1.5rem; color: var(--primary-green); font-weight: bold;">৳${price}</span>
                    <div style="display:flex; gap: 10px;">
                        <button class="btn btn-primary" id="action-buy-btn">Buy Artwork</button>
                    </div>
                </div>
            `;
        } else {
            actionContainer.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; width: 100%;">
                    <span style="color: var(--text-muted);">${price > 0 ? 'Purchased' : 'Free License'}</span>
                    <div style="display:flex; gap: 10px;">
                        <button class="btn btn-outline" id="action-download-btn">Download Now</button>
                    </div>
                </div>
            `;
        }

        // Load related images
        const relatedGrid = document.getElementById('related-grid');
        relatedGrid.innerHTML = '<div class="loader"></div>';
        
        const related = await API.fetchRandomImages('all', 1, 4);
        relatedGrid.innerHTML = related.map(img => `
            <img src="${img.url}" style="width:100%; border-radius:8px; cursor:pointer;" onclick="App.openDetailModal({id:'${img.id}', url:'${img.url}', title:'${encodeURIComponent(img.title || '')}', author:'${img.author}', authorAvatar:'${img.authorAvatar}', price:'${img.price}', description: '${encodeURIComponent(img.description || '')}', category: '${encodeURIComponent(img.category || 'other')}'})">
        `).join('');

        UI.openModal('detail-modal');
    },

    start() {
        Store.init();
        UI.updateNavbar();
        this.initEvents();
        Router.init();
    }
};

// Initialize App on Load
document.addEventListener('DOMContentLoaded', () => {
    App.start();
});
