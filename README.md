# AdCraft AI

**Turn a business idea into ready-to-publish advertisements using Agentic AI.**

Describe your business or product and get advertising copy, images, and short-form video ads. AI-powered review evaluates generated advertisements and provides improvement suggestions, while users retain control over final approval.

> **Project Status:** Functional local prototype. Runs on your own computer; no public website is currently available.

---

## Overview

AdCraft AI is an Agentic AI-powered advertising platform that simplifies the process of creating and reviewing digital advertisements. It combines AI-powered content generation, image creation, video processing, and automated quality review in one application.

It is an educational and portfolio project that explores LangGraph workflow orchestration, multimodal generative AI, REST APIs with FastAPI, automated video processing, and AI evaluation with human approval.

## Screenshots and Demo

### Landing Page

![AdCraft AI landing page](docs/landing.jpg)

### Application Dashboard

![AdCraft AI dashboard](docs/dashboard.jpg)

### Image Advertisement Example

AI creates the photo. The built-in Ad Designer then turns it into a finished ad:

- **Headline and button:** add your text and a call to action, such as "Book Your Free Class".
- **Link:** enter your website or booking page, and the short link is printed under the button. This example uses `google.com` as a placeholder.
- **QR code:** AdCraft creates it from your link, so people can scan the ad and open the page. You can change its size and position.

<img src="docs/image-ad.jpg" alt="Dance studio image ad with a headline, button, link and QR code" width="360">

A button inside a posted image cannot be clicked, which is why the QR code and short link are useful. AdCraft can also copy a caption that includes the link.

**The Ad Designer**, with a skincare ad. Text, colours, logo and QR code can all be changed, and the original image is kept:

![Ad Designer with a skincare image ad, QR code position and colour settings](docs/ad-designer.jpg)

### Video Advertisement Example

The following example demonstrates a 17-second dance studio advertisement created using AdCraft AI.

It includes three moments:
- Opening scene
- Main video content
- Final end card with a call to action

![Opening, middle and end card of a dance studio video ad](docs/video-ad.jpg)

### How a Video Advertisement Is Made

This example is a sample skincare ad.

**1. The AI plans the scenes.** Gemini watches each clip, then chooses the best moments, their order and the captions. The user can change everything before rendering.

![Scene plan with the analysed clips, captions and timings](docs/video-scene-plan.jpg)

**2. The AI reviews the finished video, and the user decides.** Gemini scores the video and suggests improvements. Nothing is approved until the user approves it.

![Finished video ad with AI scores, suggestions and approval buttons](docs/video-review.jpg)

## Key Features

| Feature | What AdCraft AI Does |
|---|---|
| **Text Ads** | Generates 5 advertising copy variations for Instagram, TikTok, or YouTube, then reviews and improves them. |
| **Image Ads** | Creates images to match your advertising text. Add headlines, logos, buttons, and QR codes. |
| **Video Ads** | Turns your own clips and photos into vertical videos of up to 30 seconds, with captions and an end card. |
| **AI Review** | Scores generated images and videos and suggests improvements. |
| **Brand Kit** | Saves your brand logo, colours, and fonts for reuse. |

## How It Works

1. **Describe your advertisement:** Enter information about the product, business, or offer.
2. **Generate advertising copy:** The AI creates five advertising text variations.
3. **Choose your content:** Select one of the generated versions.
4. **Create an advertisement:** Generate an image or upload clips and photos for a video. You can edit the video plan before rendering.
5. **Review with AI:** The application evaluates the generated advertisement and provides feedback.
6. **Make the final decision:** Approve, modify, or reject the advertisement, then download it.

**Important:** If an AI review fails, the application reports the failure instead of displaying a fabricated score.

## Agentic AI Architecture

![AdCraft AI system architecture: React frontend, FastAPI backend, agentic AI workflow, AI and media services, and Supabase](docs/architecture.png)

*Simplified overview. The exact steps are below.*

- **Text:** a LangGraph workflow runs five steps: understand the brief, research the audience, choose a strategy, write the copy, and review it. The copy goes back to the writer until it is approved, for up to 3 rounds. The research uses what Gemini already knows, not a live web search.
- **Images:** a review loop sends feedback back to the scene planner, for up to 2 revisions, and keeps the best-scoring image.
- **Videos:** one LangGraph workflow analyses the clips and plans the scenes. After the user edits the plan, a second one renders and reviews the video.

Google Gemini handles the writing, planning, and reviewing. The user always makes the final decision.

## Database Design

![ER diagram: users, campaigns, image ads, video ads, brand kits and daily usage](docs/er-diagram.png)

- One user can have many campaigns, image ads and video ads, but only one brand kit.
- One campaign can have many images and videos. The app keeps this link, so it is not a foreign key yet.
- Each image or video can point to the earlier version it was improved from.
- Row Level Security lets users read only their own rows.

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| AI and Orchestration | Google Gemini, LangGraph |
| Image Generation | FLUX image model |
| Video Processing | FFmpeg |
| Authentication, Database and Storage | Supabase |

## Local Installation

### Prerequisites

- Python 3.12
- Node.js and npm
- A Supabase project
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone https://github.com/kolathuruHarichandana/ai-ad-agent.git
cd ai-ad-agent
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and configure the required environment variables.

The frontend environment variables, located at the bottom of the example file, should be placed in:

```text
adcraft-frontend/.env
```

Never commit real API keys or secret credentials.

### 3. Configure Supabase

Follow the database setup instructions in [supabase/README.md](supabase/README.md).

### 4. Start the Backend

Open a terminal in the project root.

For Windows:

```powershell
python -m venv venv

.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt

.\venv\Scripts\python.exe -m uvicorn api:app --port 8000
```

### 5. Start the Frontend

Open a second terminal:

```powershell
cd adcraft-frontend

npm install

npm run dev
```

Open the application:

http://localhost:5173

## Testing

AdCraft AI includes **182 automated tests**. They need no API keys and never contact the AI services.

| Tests | Count | Tools |
|---|---|---|
| Backend | 128 | pytest |
| Frontend | 34 | Vitest, Testing Library |
| Database migrations and access rules | 20 | Vitest, PGlite |

Run the backend tests from the project root:

```powershell
.\venv\Scripts\python.exe -m pytest
```

Run the frontend and database tests:

```powershell
cd adcraft-frontend

npm test
```

## Security and Limitations

### Security

- **Row Level Security (RLS):** Supabase checks every database request from the app against the signed-in user. Even if someone changes the frontend code, the database returns only their own campaigns, images, and videos.
- **Verified access:** the backend checks the login and the confirmed email before creating or changing anything.
- **Usage limits:** daily limits protect the AI services from overuse.
- **Secrets:** API keys and service-role credentials stay on the server and out of this repository.

### Limitations

- Finished images and videos have public links that are difficult to guess. These links should not be treated as private or access-controlled.
- Wide clips do not fill a vertical video, so the space above and below them is blurred.
- Free AI services have daily usage limits.
- AI-generated content may contain mistakes. Always review advertisements before publishing them.

## Future Improvements

- Expand automated testing and workflow reliability.
- Improve AI-generated advertising quality.
- Enhance media processing and optimization.
- Improve documentation and developer experience.

## Author

**Harichandana**

B.Tech – Computer Science and Engineering

Interested in Agentic AI, Generative AI, and AI Engineering.

GitHub: [kolathuruHarichandana](https://github.com/kolathuruHarichandana)
