// Application State
let allReleaseNotes = []; // Flat list of parsed individual updates
let activeCategoryFilter = 'all';
let activeSearchQuery = '';
let activeSortOrder = 'newest';

// DOM Elements
const notesFeed = document.getElementById('notes-feed');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = refreshBtn.querySelector('.refresh-icon');
const searchInput = document.getElementById('search-input');
const categoryPills = document.getElementById('category-pills');
const sortSelect = document.getElementById('sort-select');
const emptyState = document.getElementById('empty-state');
const toast = document.getElementById('toast');

// Stats Counters
const statTotal = document.getElementById('stat-total');
const statFeature = document.getElementById('stat-feature');
const statAnnouncement = document.getElementById('stat-announcement');
const statIssue = document.getElementById('stat-issue');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCount = document.getElementById('char-count');
const closeModalBtn = document.getElementById('close-modal-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const modalTweetBtn = document.getElementById('modal-tweet-btn');

// Page Load Initialization
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Events
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', fetchReleaseNotes);

    // Search input (Debounced for performance)
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            activeSearchQuery = e.target.value.toLowerCase().trim();
            filterAndRenderNotes();
        }, 150);
    });

    // Category pills filter
    categoryPills.addEventListener('click', (e) => {
        if (e.target.classList.contains('pill')) {
            // Update active pill styling
            categoryPills.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
            e.target.classList.add('active');
            
            activeCategoryFilter = e.target.dataset.filter;
            syncStatsCardHighlight(activeCategoryFilter);
            filterAndRenderNotes();
        }
    });

    // Stats card click trigger category pills filter
    document.querySelectorAll('.stat-card').forEach(card => {
        card.addEventListener('click', () => {
            const targetFilter = card.dataset.filter;
            
            // Sync with pill
            categoryPills.querySelectorAll('.pill').forEach(p => {
                if (p.dataset.filter === targetFilter) {
                    p.classList.add('active');
                } else {
                    p.classList.remove('active');
                }
            });

            activeCategoryFilter = targetFilter;
            syncStatsCardHighlight(targetFilter);
            filterAndRenderNotes();
        });
    });

    // Sort order dropdown
    sortSelect.addEventListener('change', (e) => {
        activeSortOrder = e.target.value;
        filterAndRenderNotes();
    });

    // Close Modal Events
    closeModalBtn.addEventListener('click', closeTweetModal);
    modalCancelBtn.addEventListener('click', closeTweetModal);
    
    // Close modal on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !tweetModal.classList.contains('hidden')) {
            closeTweetModal();
        }
    });

    // Close modal on clicking outside the modal card
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Live character counter & validation
    tweetTextarea.addEventListener('input', updateCharCount);

    // Tweet execution button
    modalTweetBtn.addEventListener('click', executeTweet);
}

// Highlights active stats card
function syncStatsCardHighlight(filter) {
    document.querySelectorAll('.stat-card').forEach(card => {
        if (card.dataset.filter === filter) {
            card.classList.add('active-filter');
        } else {
            card.classList.remove('active-filter');
        }
    });
}

// Fetch notes from Flask backend
async function fetchReleaseNotes() {
    // Show loading spinning state
    refreshIcon.classList.add('spinning');
    refreshBtn.disabled = true;
    
    // Show Shimmer cards
    renderSkeletons();
    
    try {
        const response = await fetch('/api/release-notes');
        if (!response.ok) throw new Error('Network response was not ok');
        
        const data = await response.json();
        if (data.success) {
            parseAndProcessEntries(data.entries);
            updateStatsCounters();
            filterAndRenderNotes();
        } else {
            showErrorMessage(data.error || 'Failed to fetch release notes.');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        showErrorMessage('Unable to connect to service. Please check if the server is running.');
    } finally {
        // Stop spinning
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

// Parse Atom entries and split them by <h3> tags
function parseAndProcessEntries(entries) {
    allReleaseNotes = [];
    const parser = new DOMParser();

    entries.forEach((entry, entryIndex) => {
        const doc = parser.parseFromString(entry.content, 'text/html');
        const children = Array.from(doc.body.children);
        
        let currentCategory = 'General';
        let currentElements = [];
        
        // Formatted Date (Title is usually "June 17, 2026")
        const entryDateStr = entry.title || 'Unknown Date';
        const entryLink = entry.link || 'https://docs.cloud.google.com/bigquery/docs/release-notes';

        // Custom ID prefix for scrolling
        const baseId = `note-${entryIndex}`;

        const saveCurrentSection = () => {
            if (currentElements.length > 0) {
                const contentHtml = currentElements.map(el => el.outerHTML).join('');
                
                // Extract clean textual representation for tweet suggestions
                const contentText = currentElements
                    .map(el => el.textContent.trim())
                    .filter(txt => txt.length > 0)
                    .join(' ')
                    .replace(/\s+/g, ' '); // Clean duplicate spaces

                const sectionId = `${baseId}-${allReleaseNotes.length}`;

                // Determine category normalized
                let normCategory = currentCategory.trim();
                if (normCategory.toLowerCase().includes('feature')) normCategory = 'Feature';
                else if (normCategory.toLowerCase().includes('announcement')) normCategory = 'Announcement';
                else if (normCategory.toLowerCase().includes('issue') || normCategory.toLowerCase().includes('known issue')) normCategory = 'Issue';
                else if (normCategory.toLowerCase().includes('deprecation')) normCategory = 'Deprecation';
                else if (normCategory.toLowerCase().includes('fix') || normCategory.toLowerCase().includes('fixed')) normCategory = 'Fix';
                
                allReleaseNotes.push({
                    id: sectionId,
                    date: entryDateStr,
                    rawDate: new Date(entry.updated || Date.now()), // For robust sorting
                    link: entryLink + '#' + entryDateStr.replace(/[^a-zA-Z0-9]/g, '_'),
                    category: normCategory,
                    contentHtml: contentHtml,
                    contentText: contentText
                });
                
                currentElements = [];
            }
        };

        children.forEach(child => {
            if (child.tagName === 'H3') {
                saveCurrentSection();
                currentCategory = child.textContent.trim();
            } else {
                currentElements.push(child);
            }
        });

        saveCurrentSection();
    });
}

// Render skeleton shimmer loader
function renderSkeletons() {
    notesFeed.innerHTML = `
        <div class="shimmer-card"><div class="shimmer-dot"></div><div class="shimmer-header"><div class="shimmer-pill"></div><div class="shimmer-line short"></div></div><div class="shimmer-content"><div class="shimmer-line"></div><div class="shimmer-line"></div><div class="shimmer-line medium"></div></div></div>
        <div class="shimmer-card"><div class="shimmer-dot"></div><div class="shimmer-header"><div class="shimmer-pill"></div><div class="shimmer-line short"></div></div><div class="shimmer-content"><div class="shimmer-line text-short"></div><div class="shimmer-line"></div></div></div>
    `;
    emptyState.classList.add('hidden');
}

// Update UI stats indicators
function updateStatsCounters() {
    const total = allReleaseNotes.length;
    const features = allReleaseNotes.filter(n => n.category === 'Feature').length;
    const announcements = allReleaseNotes.filter(n => n.category === 'Announcement').length;
    const issues = allReleaseNotes.filter(n => n.category === 'Issue' || n.category === 'Deprecation').length;

    statTotal.textContent = total;
    statFeature.textContent = features;
    statAnnouncement.textContent = announcements;
    statIssue.textContent = issues;
}

// Filter, Sort and Render Notes
function filterAndRenderNotes() {
    // 1. Filter
    let filteredNotes = allReleaseNotes.filter(note => {
        // Category Filter
        let categoryMatch = false;
        if (activeCategoryFilter === 'all') {
            categoryMatch = true;
        } else if (activeCategoryFilter === 'Issue') {
            // Group issue and deprecation in stat count
            categoryMatch = (note.category === 'Issue' || note.category === 'Deprecation');
        } else {
            categoryMatch = note.category === activeCategoryFilter;
        }

        // Search Query Filter
        let searchMatch = true;
        if (activeSearchQuery) {
            searchMatch = note.contentText.toLowerCase().includes(activeSearchQuery) ||
                          note.category.toLowerCase().includes(activeSearchQuery) ||
                          note.date.toLowerCase().includes(activeSearchQuery);
        }

        return categoryMatch && searchMatch;
    });

    // 2. Sort
    filteredNotes.sort((a, b) => {
        if (activeSortOrder === 'newest') {
            return b.rawDate - a.rawDate;
        } else {
            return a.rawDate - b.rawDate;
        }
    });

    // 3. Render
    renderNotesList(filteredNotes);
}

// Build cards inside DOM
function renderNotesList(notes) {
    notesFeed.innerHTML = '';
    
    if (notes.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    notes.forEach(note => {
        const card = document.createElement('article');
        card.className = 'release-card';
        card.id = note.id;
        
        // Dot Color class
        let dotColorClass = 'dot-general';
        let badgeColorClass = 'badge-general';
        const normCat = note.category.toLowerCase();
        if (normCat.includes('feature')) { dotColorClass = 'dot-feature'; badgeColorClass = 'badge-feature'; }
        else if (normCat.includes('announce')) { dotColorClass = 'dot-announcement'; badgeColorClass = 'badge-announcement'; }
        else if (normCat.includes('issue')) { dotColorClass = 'dot-issue'; badgeColorClass = 'badge-issue'; }
        else if (normCat.includes('deprecat')) { dotColorClass = 'dot-deprecation'; badgeColorClass = 'badge-deprecation'; }
        
        card.innerHTML = `
            <div class="card-dot ${dotColorClass}"></div>
            <div class="card-header">
                <div class="card-meta">
                    <span class="badge ${badgeColorClass}">${note.category}</span>
                    <span class="card-date">${note.date}</span>
                </div>
                <div class="card-utility-actions">
                    <button class="btn-icon copy-btn" title="Copy text to clipboard">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>
                    </button>
                    <a href="${note.link}" target="_blank" class="btn-icon" title="View official doc">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                    </a>
                </div>
            </div>
            <div class="card-body">
                ${note.contentHtml}
            </div>
            <div class="card-footer">
                <button class="btn btn-secondary select-btn">
                    <span>Focus</span>
                </button>
                <button class="btn btn-tweet tweet-btn">
                    <svg viewBox="0 0 24 24" fill="currentColor" class="icon">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet This</span>
                </button>
            </div>
        `;

        // Event: Focus card (Visual selection highlight)
        card.querySelector('.select-btn').addEventListener('click', () => {
            const isSelected = card.classList.contains('selected-card');
            document.querySelectorAll('.release-card').forEach(c => c.classList.remove('selected-card'));
            if (!isSelected) {
                card.classList.add('selected-card');
                card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });

        // Event: Copy card content
        card.querySelector('.copy-btn').addEventListener('click', () => {
            const rawText = `Google Cloud BigQuery Update (${note.date}) - ${note.category}:\n\n${note.contentText}\n\nRead more: ${note.link}`;
            navigator.clipboard.writeText(rawText).then(() => {
                showToast("Copied to clipboard!");
            });
        });

        // Event: Tweet trigger
        card.querySelector('.tweet-btn').addEventListener('click', () => {
            openTweetModal(note);
        });

        notesFeed.appendChild(card);
    });
}

// Open Tweet Modal with prefilled smart content
function openTweetModal(note) {
    // Highlight the card selected
    document.querySelectorAll('.release-card').forEach(c => c.classList.remove('selected-card'));
    document.getElementById(note.id).classList.add('selected-card');

    // Create optimized pre-composed tweet draft
    const baseHashtags = " #BigQuery #GCP";
    const baseHeader = `BigQuery ${note.category} (${note.date}): `;
    const baseFooter = `\n\nRead more: ${note.link}${baseHashtags}`;
    
    // Remaining count for description
    const totalRemaining = 280 - baseHeader.length - baseFooter.length;
    
    let snippet = note.contentText;
    if (snippet.length > totalRemaining) {
        // Cut nicely at word boundary
        snippet = snippet.substring(0, totalRemaining - 4);
        const lastSpace = snippet.lastIndexOf(' ');
        if (lastSpace > 0) {
            snippet = snippet.substring(0, lastSpace);
        }
        snippet += "...";
    }

    const prefilledTweet = `${baseHeader}${snippet}${baseFooter}`;
    
    tweetTextarea.value = prefilledTweet;
    updateCharCount();

    // Show modal
    tweetModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Lock background scroll
    tweetTextarea.focus();
}

function closeTweetModal() {
    tweetModal.classList.add('hidden');
    document.body.style.overflow = ''; // Restore background scroll
}

// Live character counter updates
function updateCharCount() {
    const len = tweetTextarea.value.length;
    charCount.textContent = len;
    
    // Alert colors
    if (len > 280) {
        charCount.className = 'char-counter danger';
        modalTweetBtn.disabled = true;
    } else if (len > 250) {
        charCount.className = 'char-counter warning';
        modalTweetBtn.disabled = false;
    } else {
        charCount.className = 'char-counter';
        modalTweetBtn.disabled = false;
    }
}

// Open Twitter Web Intent URL with custom draft
function executeTweet() {
    const text = tweetTextarea.value;
    if (text.length > 280) return;
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank');
    closeTweetModal();
}

// Toast toast helper
function showToast(message) {
    toast.textContent = message;
    toast.classList.remove('hidden');
    toast.style.opacity = '1';
    
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.classList.add('hidden'), 200);
    }, 2500);
}

// UI Error message helper
function showErrorMessage(message) {
    notesFeed.innerHTML = `
        <div class="empty-state" style="padding: 40px 0; text-align: center; color: #f43f5e;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="empty-icon" style="color: #f43f5e;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
            <h3>Service Temporarily Unavailable</h3>
            <p>${message}</p>
            <button class="btn btn-secondary" style="margin-top: 16px;" onclick="fetchReleaseNotes()">Try Again</button>
        </div>
    `;
}
