import os
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, send_from_directory
import requests

app = Flask(__name__, template_folder='templates', static_folder='static')

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        # Fetch the atom XML feed from Google Cloud docs
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse XML
        root = ET.fromstring(response.content)
        
        # Atom namespaces
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry_el in root.findall('atom:entry', ns):
            title_el = entry_el.find('atom:title', ns)
            updated_el = entry_el.find('atom:updated', ns)
            id_el = entry_el.find('atom:id', ns)
            
            # Find the alternate link
            link_el = None
            for l in entry_el.findall('atom:link', ns):
                if l.get('rel') == 'alternate' or not l.get('rel'):
                    link_el = l
                    break
            
            link = link_el.get('href') if link_el is not None else ""
            
            content_el = entry_el.find('atom:content', ns)
            content = content_el.text if content_el is not None else ""
            
            entries.append({
                'title': title_el.text if title_el is not None else "",
                'updated': updated_el.text if updated_el is not None else "",
                'id': id_el.text if id_el is not None else "",
                'link': link,
                'content': content
            })
            
        return jsonify({
            'success': True,
            'entries': entries
        })
    except Exception as e:
        print(f"Error fetching release notes: {e}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    # Running Flask app on localhost, port 5000
    app.run(debug=True, host='127.0.0.1', port=5000)
