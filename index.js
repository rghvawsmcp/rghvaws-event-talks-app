#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import open from 'open';
import readline from 'readline';
import { fetchNews, VALID_TOPICS } from './newsService.js';

// Setup CLI Options
program
  .name('google-news')
  .description('A premium CLI to fetch and read Google News')
  .version('1.0.0')
  .option('-s, --search <query>', 'Search for specific news keywords')
  .option('-t, --topic <topic>', `Filter news by topic (${VALID_TOPICS.map(t => t.toLowerCase()).join(', ')})`)
  .option('-l, --limit <number>', 'Number of news items to fetch', (val) => parseInt(val, 10), 10);

program.parse(process.argv);

const options = program.opts();

// Main Execution
async function main() {
  // If the user runs the script without any query arguments, we go into interactive mode
  const isInteractive = !options.search && !options.topic;

  try {
    console.log(chalk.bold.cyan('\n📰 Google News CLI - Fetching latest stories...\n'));
    
    const feed = await fetchNews({
      search: options.search,
      topic: options.topic,
      limit: options.limit
    });

    displayNews(feed);

    if (isInteractive && feed.items.length > 0) {
      await startInteractiveLoop(feed.items);
    }
  } catch (error) {
    console.error(chalk.bold.red(`\n❌ Error: ${error.message}\n`));
    process.exit(1);
  }
}

function displayNews(feed) {
  console.log(chalk.bold.bgCyan.black(`  ${feed.title.toUpperCase()}  `));
  console.log();

  if (feed.items.length === 0) {
    console.log(chalk.yellow('No news items found.'));
    return;
  }

  feed.items.forEach(item => {
    const pubDateStr = item.pubDate ? item.pubDate.toLocaleString() : 'Unknown Date';
    console.log(`${chalk.bold.green(item.index + '.')} ${chalk.bold(item.title)}`);
    console.log(`   ${chalk.dim('Source:')} ${chalk.magenta(item.source)} | ${chalk.dim('Published:')} ${chalk.gray(pubDateStr)}`);
    console.log(`   ${chalk.dim('Link:')} ${chalk.blue.underline(item.link)}`);
    console.log();
  });
}

function startInteractiveLoop(items) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    console.log(chalk.bold.yellow('💡 Interactive Mode Active:'));
    console.log(`Enter an ${chalk.bold('article number')} (1-${items.length}) to open it in your browser, or ${chalk.bold('q')} to quit.\n`);

    const ask = () => {
      rl.question(chalk.bold.cyan('Select option > '), async (answer) => {
        const trimmed = answer.trim().toLowerCase();
        
        if (trimmed === 'q' || trimmed === 'quit' || trimmed === 'exit') {
          console.log(chalk.green('\nGoodbye! 👋\n'));
          rl.close();
          resolve();
          return;
        }

        const num = parseInt(trimmed, 10);
        if (!isNaN(num) && num >= 1 && num <= items.length) {
          const item = items[num - 1];
          console.log(chalk.yellow(`\nOpening in browser: "${item.title}"...\n`));
          try {
            await open(item.link);
          } catch (err) {
            console.error(chalk.red(`Failed to open link: ${err.message}`));
          }
          ask();
        } else {
          console.log(chalk.red(`\nInvalid input. Please enter a number between 1 and ${items.length}, or 'q' to quit.\n`));
          ask();
        }
      });
    };

    ask();
  });
}

main();
