import httpx
from bs4 import BeautifulSoup


def extract_lyrics_title_and_labels(url: str) -> dict:
    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        response = client.get(url)
        response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")

    title = ""
    title_tag = soup.find("h3", class_="post-title")
    if title_tag:
        title = title_tag.get_text(strip=True)
    else:
        title = soup.title.string.strip() if soup.title and soup.title.string else "Untitled"

    post_body = soup.find(class_="post-body")
    lyrics = ""
    if post_body:
        for script in post_body.find_all(["script", "style"]):
            script.decompose()

        paragraphs = post_body.find_all("p")
        if len(paragraphs) > 1:
            for paragraph in paragraphs[:-1]:
                br_tag = soup.new_tag("br")
                paragraph.insert_after(br_tag)

        lyrics = str(post_body)

    labels = []
    label_container = soup.find(class_="post-labels")
    if label_container:
        label_links = label_container.find_all("a")
        labels = [label.get_text(strip=True) for label in label_links]

    return {"title": title, "lyrics": lyrics, "labels": labels}
