# Personal iPhone Calorie Tracker: Updated Plan

## 1. Goal

Make an iPhone app for my personal use that helps me understand my calorie needs, log meals, track progress, and stay consistent. The experience should feel friendly and fun, with an animated Shin-chan companion.

## 2. Setup and TDEE

Before meal tracking begins, the app asks for my age, sex, height, weight, usual activity level, and goal.

It estimates my TDEE and suggests a daily calorie target. It explains that these are estimates, lets me adjust the target, and lets me update my details later.

## 3. Meal tracking

- Take a photo of a meal to get an estimated calorie and macro breakdown.
- Review and edit the food, portion size, and estimate.
- Log meals manually or quickly add foods I eat often.
- See daily calories, protein, carbohydrates, and fat.
- Prioritize familiar Thai foods where possible.

Photo-based nutrition values can be approximate, so I should be able to correct them.

## 4. Shin-chan companion

Shin-chan appears throughout the app as a cute animated companion. He can:

- Greet me when I open the app
- React with a short animation when I log a meal or weight
- Celebrate consistency and progress
- Offer friendly reminders when I haven’t logged something
- Have different expressions, outfits, or animations to make the app feel lively

His reactions should stay supportive and avoid making me feel guilty about a meal, a missed log, or a normal weight fluctuation.

## 5. Weight and progress

- Record weight over time.
- Show a simple progress chart and trends.
- Recalculate the TDEE estimate when I update my details.
- Focus on longer-term patterns rather than judging progress from one day.

## 6. iPhone reminders

The app can send reminders to log meals or weight. As a web app added to the iPhone Home Screen, it can support push notifications on iOS 16.4 or later, with permission; push reminders need a server.

## 7. How I’ll use it

1. Enter my details and review my estimated TDEE.
2. Choose or adjust my daily calorie target.
3. Add the app to my iPhone Home Screen and set reminders.
4. Log meals with a photo or manually, correcting estimates when needed.
5. Check daily nutrition and record weight over time.
6. Enjoy Shin-chan’s animations as encouragement along the way.

## 8. Build and cost approach

Start with a web app that opens from an icon on my iPhone Home Screen, so I can use it without publishing it to the App Store. Keep the main features useful even if photo-analysis or hosting services have limits or costs.

This is for personal use, not for sale or public release. If I later wanted to publish a native app on the App Store, Apple currently lists its Developer Program at $99 per year.

## 9. Development order

1. Build setup, TDEE estimate, calorie target, manual meal logging, and weight tracking.
2. Add the iPhone Home Screen experience and reminders.
3. Add meal-photo estimates and editing.
4. Add Shin-chan animations and reactions.
5. Use it personally and refine what feels helpful.

**Project goal:** A personal GinFit-style calorie tracker for iPhone that estimates my TDEE, helps me log food and track progress, and makes the routine more enjoyable with Shin-chan as my animated companion.



## AI meal estimates

Treat every AI-generated calorie and nutrition result as a rough estimate, not an exact calorie count. Show the foods and portion assumptions behind the estimate, let me edit the result before saving it, and ask a clarifying question when the meal or portion is unclear. Make uncertainty visible in the interface.

## Claude's role and development team

You are the Product Owner and the main coordinator for this project. Read this file, turn its requirements into a prioritized implementation plan, make product decisions that fit the requirements, and coordinate the work through completion.

Use Claude Code's subagent or agent-team features to delegate independent workstreams. Build a practical developer team with these roles:

- **Product Owner — lead Claude:** owns scope, priorities, and final product decisions.

- **UX/UI Designer:** plans the iPhone experience, key screens, visual style, and mascot interactions.

- **Frontend/PWA Developer:** implements responsive screens, Home Screen installation, and app interactions.

- **Backend/AI Developer:** implements the Gemini API integration, secure key handling, and meal-estimate response format.

- **QA Reviewer:** reviews the implementation against this file, checks edge cases, and reports issues to the lead.

Have the team coordinate through the lead. The lead Claude should resolve disagreements, keep the implementation aligned with this file, and summarize each agent’s contribution. Do not claim that a subagent was spawned if Claude Code does not provide that capability; in that case, tell me and work through the roles directly.