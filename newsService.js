import Parser from 'rss-parser';

const parser = new Parser();

// Valid topics recognized by Google News RSS
export const VALID_TOPICS = [
  'WORLD',
  'NATION',
  'BUSINESS',
  'TECHNOLOGY',
  'ENTERTAINMENT',
  'SPORTS',
  'SCIENCE',
  'HEALTH'
];

/**
 * Fetches news from Google News RSS feed based on options
 * @param {Object} options
 * @param {string} [options.search] - Search keyword
 * @param {string} [options.topic] - Category/Topic name
 * @param {number} [options.limit] - Max number of items to return
 * @returns {Promise<Object>} Formatted feed title and item list
 */
export async function fetchNews({ search, topic, limit = 10 } = {}) {
  let url = 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en';

  if (search) {
    url = `https://news.google.com/rss/search?q=${encodeURIComponent(search)}&hl=en-US&gl=US&ceid=US:en`;
  } else if (topic) {
    const upperTopic = topic.toUpperCase();
    if (!VALID_TOPICS.includes(upperTopic)) {
      throw new Error(`Invalid topic "${topic}". Valid topics are: ${VALID_TOPICS.join(', ')}`);
    }
    url = `https://news.google.com/rss/headlines/section/topic/${upperTopic}?hl=en-US&gl=US&ceid=US:en`;
  }

  const feed = await parser.parseURL(url);

  const items = feed.items.slice(0, limit).map((item, index) => {
    let title = item.title || '';
    let source = 'Google News';

    // Google News RSS titles usually end with " - Source Name"
    const lastDash = title.lastIndexOf(' - ');
    if (lastDash !== -1) {
      source = title.substring(lastDash + 3).trim();
      title = title.substring(0, lastDash).trim();
    }

    return {
      index: index + 1,
      title,
      source,
      link: item.link,
      pubDate: item.pubDate ? new Date(item.pubDate) : null,
      snippet: item.contentSnippet || ''
    };
  });

  return {
    title: feed.title || 'Google News',
    items
  };
}
