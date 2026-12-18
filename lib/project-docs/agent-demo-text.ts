import type { AgentDiagramKind } from "./agent-diagrams";

/*
 * The mock agent's canned first draft (agent-demo.ts): one fictional project, QueueEase, written for every heading
 * the writer's outlines have, so the demo fills any format. Not shown to students outside the demo.
 */

export const demoProject = {
  topic: "an online token and queue management system for a hospital outpatient department",
  title: "QueueEase: An Online Token and Queue Management System for a Hospital Outpatient Department",
  abstract: [
    "Crowded waiting halls are a daily problem in the outpatient department (OPD) of many hospitals " +
      "in Nepal. Patients arrive early, stand in a line to collect a paper token, and then wait " +
      "without knowing when the doctor will call them. This project presents QueueEase, an online token " +
      "and queue management system built for the OPD of [Hospital name]. A patient books a token from " +
      "the web application or at a kiosk in the hospital, watches a live position and an estimated " +
      "waiting time, and receives a Short Message Service (SMS) when the turn is close. Reception " +
      "staff open and close counters, issue walk-in tokens and mark emergency or elderly patients. " +
      "Doctors call the next patient with one button, and an administrator reads daily reports on " +
      "waiting time and patient load. The frontend uses React, the backend uses Node.js with Express, " +
      "the data is stored in PostgreSQL, and Socket.IO pushes live changes to every open screen. The " +
      "waiting time is estimated from a moving average of recent consultation times at each counter. " +
      "Unit, integration, system and beta testing check that the main flows work and that patients " +
      "need fewer visits to the reception desk.",
  ].join("\n"),
  abstractShort: [
    "QueueEase is an online token and queue management system for the outpatient department of " +
      "[Hospital name]. A patient books a token on the web or at a kiosk, sees a live position and an " +
      "estimated waiting time, and gets an SMS when the turn is close. Reception staff manage " +
      "counters, doctors call the next patient, and an administrator reads daily reports. The system " +
      "uses React, Node.js with Express, PostgreSQL and Socket.IO, and it estimates waiting time from " +
      "recent consultation times at each counter.",
  ].join("\n"),
  acknowledgement: [
    "We would like to thank our supervisor, [Supervisor's name], for the guidance, patience and " +
      "honest feedback given during every stage of this project. The regular meetings helped us to " +
      "keep the work on a clear path.",
    "We are also grateful to [Head of Department's name] and all the teachers of [College name] for " +
      "the knowledge and the support that made this project possible. We thank the staff of the " +
      "outpatient department who answered our questions about how patients are handled each morning.",
    "Finally, we thank our friends and family for their encouragement and for testing the " + "application with us.",
  ].join("\n"),
  abbreviations: [
    "API: Application Programming Interface",
    "DFD: Data Flow Diagram",
    "ER: Entity Relationship",
    "JWT: JSON Web Token",
    "OPD: Outpatient Department",
    "REST: Representational State Transfer",
    "SMS: Short Message Service",
    "SQL: Structured Query Language",
  ].join("\n"),
  /** Each heading's text, by its exact title. */
  texts: {
    Introduction: [
      "The outpatient department (OPD) of [Hospital name] serves a large number of patients every " +
        "morning. Most of them come early, collect a paper token at the reception desk and then wait in " +
        "the hall for a doctor to call a number.",
      "A patient has no way to know how many people are ahead or how long the wait will be. Some " +
        "patients leave the hall for tea or a short errand and miss their turn. Others crowd near the " +
        "consultation room door.",
      "QueueEase is an online token and queue management system that replaces the paper token. A " +
        "patient books a token from the web application or a kiosk, follows the live position, and " +
        "receives an SMS when the turn is close.",
    ].join("\n"),
    "Aim and Scope": [
      "The aim of QueueEase is to reduce confusion and crowding in the OPD by moving the token and the " +
        "queue online.",
      "The scope covers token booking from the web and from a kiosk, live position and waiting time, " +
        "SMS reminders, counter management, a doctor's call screen and daily reports for one hospital.",
      "The scope does not cover online payment, patient medical records, appointment booking for " +
        "another day or other departments such as the emergency ward.",
      "The system is meant to run on the ordinary computers and phones already used at the hospital.",
    ].join("\n"),
    Objectives: [
      "The objectives of QueueEase are listed below.",
      "- To replace the paper token with an online token.",
      "- To show patients their live position and an estimated waiting time.",
      "- To remind patients by SMS when the turn is near.",
      "- To help staff and doctors keep the queue in order and to give the administrator daily reports.",
      "These objectives are measured in the testing chapter by counting booked tokens, SMS messages " +
        "and answered reports.",
      "Meeting them together should shorten the time that patients spend standing in the hall.",
    ].join("\n"),
    "Study of Previous Systems": [
      "Hospitals in Nepal mostly use paper token systems, where a staff member writes or prints a " +
        "number and a patient waits in the hall until it is called. This works for a small crowd but " +
        "gives the patient no information.",
      "General appointment apps let a patient choose a day and a time, but they are made for booked " +
        "visits and do not handle walk-in patients, who form most of an OPD crowd. They also do not show " +
        "a live position.",
      "QueueEase takes the useful part of both. It keeps the simple token of the paper system and adds " +
        "the online booking and the reminders of an appointment app, with a live queue that adjusts as " +
        "consultations finish.",
    ].join("\n"),
    "Problem and Proposed Solution": [
      "The OPD relies on paper tokens handed out at one desk. Patients cannot see their position, so " +
        "they stay near the consultation room and the hall becomes crowded. Staff answer the same " +
        "question again and again: how many people are before me.",
      "A patient who steps away misses the call, and the doctor loses time waiting. Emergency and " +
        "elderly patients are handled by shouting and manual changes to the order.",
      "QueueEase solves this with an online token, a live position, an SMS reminder and a priority " +
        "rule for urgent cases.",
    ].join("\n"),
    Requirements: [
      "The needs of QueueEase come from the patients who wait, the staff who run the desk and the " +
        "doctors who see patients. They are divided into functional requirements, which describe what " +
        "the system does, and non-functional requirements, which describe how well it does it.",
      "Each requirement has a priority. Booking a token, showing the position and calling the next " +
        "patient are marked high because the system has no value without them. Reports and SMS reminders " +
        "follow next.",
      "The sections that follow list each requirement and its priority so that the work can be planned " +
        "and tested.",
    ].join("\n"),
    "Functional Requirements": [
      "QueueEase offers the following functions to its four kinds of users.",
      "1. A patient can register with a phone number and book a token for a department.",
      "2. A kiosk user can book a walk-in token without an account.",
      "3. The system shows the live queue position and the estimated waiting time of a token.",
      "4. The system sends an SMS when three patients are left ahead of a token.",
      "5. Reception staff can open and close counters and mark a patient as elderly or emergency.",
      "6. A doctor can call the next patient, skip a patient who is absent, and finish a consultation.",
      "7. The administrator can view daily reports on waiting time, patient load and skipped tokens.",
    ].join("\n"),
    "Non-Functional Requirements": [
      "QueueEase must also meet the following quality needs.",
      "- Performance: a queue screen updates within two seconds of a change at a counter.",
      "- Availability: the system stays usable during the OPD hours from 7 a.m. to 3 p.m.",
      "- Security: passwords are stored as hashes, staff routes need a login, and patient data is " +
        "shown only to its owner.",
      "- Usability: the kiosk screen uses large buttons and plain words so that a first-time user can " +
        "book in under a minute.",
      "- Maintainability: the code is split into modules so that a new department can be added without " +
        "changes to the core.",
    ].join("\n"),
    "Background of the Project": [
      "Queues form wherever the number of people arriving is more than the number that a service can " +
        "handle at one time. In a hospital OPD the arrival is uneven, with a rush in the early morning " +
        "and a slow period after noon.",
      "A queue management system keeps the order of people, shows their position and informs them when " +
        "the turn is near. Such systems are common in banks and offices, and the same idea fits a " +
        "hospital.",
      "In QueueEase the order follows first come first served, with priority for elderly patients and " +
        "emergency cases. A Short Message Service (SMS) tells the patient when to return to the hall.",
    ].join("\n"),
    "Project Objectives": [
      "The project has one main goal, which is to make the wait at the OPD shorter to bear and easier " +
        "to manage. It aims to meet the following objectives.",
      "- To let patients book a token online or at a kiosk without standing in a line.",
      "- To show each patient a live queue position and an estimated waiting time.",
      "- To send an SMS to the patient when the turn is close.",
      "- To give reception staff, doctors and the administrator tools to run the queue and read daily " + "reports.",
    ].join("\n"),
    "Purpose, Scope and Applicability": [
      "This section explains the purpose, the scope and the applicability of QueueEase in turn. The " +
        "purpose is to give the OPD a simple online queue. The scope sets the limits of the work. The " +
        "applicability shows where else the same idea can be used.",
      "Each of these three parts is given in its own subsection below, so that the reader can find the " +
        "limits of the project quickly. Together they show what QueueEase does, for whom it is made and " +
        "in which other places the same design can serve.",
    ].join("\n"),
    Purpose: [
      "The purpose of QueueEase is to give the OPD of [Hospital name] a simple online way to issue " +
        "tokens, keep the queue in order and tell patients when to come back to the hall.",
      "It helps the patient to wait with less stress, helps the reception to answer fewer repeated " +
        "questions and helps the doctor to see patients in a steady flow.",
      "It also gives the administrator a clear record of the real waiting time, which the paper token " + "never gave.",
    ].join("\n"),
    Scope: [
      "QueueEase covers one hospital and the OPD departments that use tokens. A patient can book a " +
        "token from the web application or at a kiosk, follow the live position and receive an SMS " +
        "reminder.",
      "Reception staff manage counters and priority flags, doctors call the next patient, and an " +
        "administrator reads daily reports. The system runs in a web browser and needs no installation " +
        "on a patient's phone.",
      "Patients with an account can see their past tokens, while kiosk users need only to choose a " + "department.",
    ].join("\n"),
    Applicability: [
      "QueueEase applies to any OPD where patients take a token and wait for a doctor. A small " +
        "hospital can use it with one counter, and a larger one can add counters and departments from " +
        "the admin screen.",
      "The same idea can also fit a clinic, a diagnostic laboratory or a pharmacy counter, because " +
        "each of them has a line of people waiting for one service.",
      "In each case the main change is the list of departments and counters, which the administrator " + "can edit.",
    ].join("\n"),
    "Achievements of the System": [
      "QueueEase reached its main goals. A patient could book a token from the web or the kiosk and " +
        "follow the live position without refreshing the page.",
      "SMS reminders were sent when three patients were left ahead of a token. The waiting time " +
        "estimate stayed within about five minutes of the real wait in the beta round. Staff could open " +
        "a counter and mark an elderly or emergency patient in a few clicks, and the administrator could " +
        "read the daily report on one screen.",
    ].join("\n"),
    "Organization of the Report": [
      "The report is organised into chapters as follows.",
      "- Chapter 1 introduces the problem, the aim, the scope and the objectives of the project.",
      "- Chapter 2 studies the technologies, the requirements and the analysis of the problem.",
      "- Chapter 3 presents the design of the system, its data and its interface.",
      "- Chapter 4 describes the implementation and the testing of the system.",
      "- Chapter 5 gives the results and the conclusions, and suggests future work.",
      "A list of references and the appendices follow the last chapter.",
    ].join("\n"),
    "Report Organization": [
      "The report is organised into chapters as follows.",
      "- Chapter 1 introduces the problem, the aim, the scope and the objectives of the project.",
      "- Chapter 2 studies the technologies, the requirements and the analysis of the problem.",
      "- Chapter 3 presents the design of the system, its data and its interface.",
      "- Chapter 4 describes the implementation and the testing of the system.",
      "- Chapter 5 gives the results and the conclusions, and suggests future work.",
      "A list of references and the appendices follow the last chapter.",
    ].join("\n"),
    "Survey of Technologies": [
      "Several web technologies were studied before the stack was chosen. React was selected for the " +
        "frontend because its components suit a screen that changes often, such as a live queue.",
      "Node.js with Express was selected for the backend, since one language can then be used on both " +
        "sides. PostgreSQL was chosen over a document store because tokens, counters and patients are " +
        "related records.",
      "Socket.IO was chosen for live updates because it falls back to normal requests when a " +
        "connection is weak. An SMS gateway, [SMS gateway name], sends the reminder messages through its " +
        "API.",
    ].join("\n"),
    "Requirements and Analysis": [
      "The analysis starts from the OPD workflow. A patient arrives, takes a token, waits, is called " +
        "and is consulted. Each step was studied to find where time and information are lost.",
      "The findings are turned into a problem definition, a list of requirements, a plan and a first " +
        "description of the product.",
      "The sections below show the problem, the written requirements, the plan and the tools. They " +
        "also give a first view of the product and the models that describe its data and its flow.",
    ].join("\n"),
    "Problem Definition": [
      "Patients in the OPD wait without knowing their position. They stay near the doctor's room, miss " +
        "their turn when they step out, and ask the reception again and again.",
      "The reception has no tool to change the order for elderly and emergency patients except by " +
        "hand. The doctor cannot see how many patients are waiting. The administrator has no record of " +
        "waiting times to plan staff and counters.",
      "The problem is therefore both one of information and one of order, and a good system has to " +
        "address the two together.",
    ].join("\n"),
    "Requirements Specification": [
      "The requirements are collected from the OPD workflow and written as functions and qualities. " +
        "The system lets a patient book a token, view the position and receive an SMS. It lets staff " +
        "manage counters and flags, and it lets a doctor call patients in order.",
      "Each requirement is stated so that it can be tested. For example, a queue screen must update " +
        "within two seconds, and a token must expire 15 minutes after its slot if the patient does not " +
        "arrive.",
    ].join("\n"),
    "Planning and Scheduling": [
      "The project is planned in phases: study and requirements, design, implementation, testing and " +
        "report writing. Each phase has a start week, an end week and a result that can be checked.",
      "The backend and the database are built before the screens, because the screens depend on the " +
        "data. Testing runs alongside each module and ends with a beta round with a few real users. The " +
        "Gantt chart shows the weeks.",
      "A small buffer is kept in the last weeks for fixes that come out of the beta round.",
    ].join("\n"),
    "Software and Hardware Requirements": [
      "The software needed for development and use is listed below.",
      "- Node.js, Express and Socket.IO for the backend.",
      "- React with a modern browser for the frontend.",
      "- PostgreSQL as the database.",
      "- An SMS gateway, [SMS gateway name], for reminders.",
      "The hardware needed is a development computer with 8 GB of memory, a server with 2 GB of memory " +
        "for hosting, and a touch tablet fixed on a stand as the kiosk.",
      "A patient needs only a phone or a computer with a web browser and an internet connection.",
    ].join("\n"),
    "Preliminary Product Description": [
      "QueueEase is a web application with four kinds of users: patients, reception staff, doctors and " +
        "an administrator. A patient books a token and follows the position. The reception opens " +
        "counters and marks priority patients. A doctor presses one button to call the next patient.",
      "A background job checks the queue and sends an SMS when three patients are left ahead. The " +
        "administrator opens a report screen for waiting times and patient numbers of any day.",
      "Together these parts make a complete token cycle, from booking to the end of a consultation.",
    ].join("\n"),
    "Conceptual Models": [
      "The conceptual model shows the main things in the system and how they relate. A patient owns " +
        "many tokens. A token belongs to a department and is served at one counter. A doctor works at a " +
        "counter and finishes many consultations. The figure below shows the entity relationship (ER) " +
        "diagram.",
    ].join("\n"),
    Design: [
      "The design of QueueEase has three parts: the structure of the system, the database and the " +
        "interface. The system follows a client and server style, where the React frontend talks to an " +
        "Express API over Representational State Transfer (REST) and to Socket.IO for live changes.",
      "The data lives in PostgreSQL. The interface is made of a patient view, a kiosk view, a " +
        "reception screen, a doctor screen and an admin screen. All of them share the same API.",
      "The sections below describe each part in turn and end with a short summary of the chapter.",
    ].join("\n"),
    "System Design": [
      "The backend is split into modules for authentication, tokens, counters, queue, notifications " +
        "and reports. Each module has its own routes and services, and the queue module owns the " +
        "ordering rules.",
      "When a token changes state, the server saves it in PostgreSQL and then sends an event through " +
        "Socket.IO to the screens that are watching that department. The notification module sends the " +
        "SMS through the gateway.",
      "Keeping each concern in its own module makes the code easier to test and to change later.",
    ].join("\n"),
    "Database Design": [
      "The database has tables for users, patients, departments, counters, tokens, consultations and " +
        "SMS logs. A token stores the patient, the department, the priority flag, the status and the " +
        "times of booking, calling and finishing.",
      "Foreign keys link the tables so that a token cannot exist without a patient and a department. " +
        "Indexes on the department and status columns keep the queue query fast.",
      "The tables follow the third normal form, so a patient's name or phone number is saved in one " + "place only.",
    ].join("\n"),
    "Interface Design": [
      "The interface is built for people who may be ill or in a hurry. The patient view shows one " +
        "large card with the token number, the position and the estimated wait. The kiosk shows big " +
        "buttons for each department.",
      "The reception screen shows the counters and the list of waiting tokens, with a single action to " +
        "mark a patient as elderly or emergency. The doctor screen has one main button, Call next. " +
        "Colours and text sizes follow simple contrast rules so that the screens are readable at a " +
        "distance.",
    ].join("\n"),
    Summary: [
      "The chapter explained how QueueEase is designed. The system uses a React frontend, an Express " +
        "API and a PostgreSQL database, with Socket.IO for live changes. The data model links patients, " +
        "tokens, counters and consultations, and the interface offers five views for the four kinds of " +
        "users.",
      "The next chapter explains how the design was turned into code and how the code was tested at " + "each level.",
      "The design keeps the parts separate, so a change to one module does not break the others. The " +
        "same design also lets the hospital add a department by adding rows to the database and not by " +
        "changing code.",
    ].join("\n"),
    "Study of Existing System / Literature Review": [
      "Hospitals in Nepal mostly use paper token systems, where a staff member writes or prints a " +
        "number and a patient waits in the hall until it is called. This works for a small crowd but " +
        "gives the patient no information.",
      "General appointment apps let a patient choose a day and a time, but they are made for booked " +
        "visits and do not handle walk-in patients, who form most of an OPD crowd. They also do not show " +
        "a live position.",
      "Studies on queue management in service places agree on a few points. Patients accept a long " +
        "wait more easily when they know how long it will be. A visible position lowers the number of " +
        "questions asked at the desk. A reminder message lets people use the waiting time for something " +
        "else.",
    ].join("\n"),
    "Background Study and Literature Review": [
      "This chapter has two parts. The background study explains how a queue works and how an OPD " +
        "handles patients today. The literature review collects the ideas that earlier work offers on " +
        "queues and waiting time.",
      "The background study comes first and shows how a hospital queue works. The literature review " +
        "follows and gathers the lessons from earlier work on waiting lines and on waiting time " +
        "estimates. Both parts guide the choices made in the design of QueueEase.",
      "The chapter closes with a short list of ideas that were carried into the design.",
    ].join("\n"),
    "Background Study": [
      "Queues form wherever the number of people arriving is more than the number that a service can " +
        "handle at one time. In a hospital OPD the arrival is uneven, with a rush in the early morning " +
        "and a slow period after noon.",
      "A queue management system keeps the order of people, shows their position and informs them when " +
        "the turn is near. Such systems are common in banks and offices, and the same idea fits a " +
        "hospital.",
      "In QueueEase the order follows first come first served, with priority for elderly patients and " +
        "emergency cases. A Short Message Service (SMS) tells the patient when to return to the hall.",
    ].join("\n"),
    "Literature Review": [
      "Studies on queue management in service places agree on a few points. Patients accept a long " +
        "wait more easily when they know how long it will be. A visible position lowers the number of " +
        "questions asked at the desk. A reminder message lets people use the waiting time for something " +
        "else.",
      "Work on waiting time estimates usually uses the average time of recent services instead of one " +
        "fixed value, because a doctor's pace changes during the day.",
      "These points shape QueueEase. It shows the position, sends a reminder and estimates the wait " +
        "from a moving average of recent consultations.",
    ].join("\n"),
    "Study of Existing System": [
      "The current OPD process will be studied by watching the reception desk and the hall on two " +
        "mornings and by talking to the staff. The paper token system will be noted step by step, with " +
        "the time that each step takes.",
      "The study will also find where patients lose time and where staff repeat the same answers.",
      "The result will be a short description of the present process, which the new system will then " +
        "be compared against.",
      "The notes will also record how many patients arrive in each hour, which will help to test the " +
        "waiting time estimate.",
    ].join("\n"),
    "Implementation and Testing": [
      "The system was built module by module, starting with the database and the authentication, then " +
        "the token and queue logic, and last the screens. After each module was finished, it was tested " +
        "before the next one began.",
      "Testing was done at four levels: unit, integration, system and beta. This chapter explains the " +
        "way the code was written and the way each level of testing was carried out.",
      "The chapter ends with the changes that were made after the tests and the beta round.",
    ].join("\n"),
    "Implementation Approaches": [
      "A module-first approach was followed. The backend was written as separate Express modules, each " +
        "with routes, services and database queries. The React screens were then built against the " +
        "finished API.",
      "Live updates were added with Socket.IO rooms, one room for each department, so that a change " +
        "reaches only the screens that need it. The SMS reminder was placed in a separate job that runs " +
        "every 30 seconds, so a slow gateway never delays the queue.",
      "Small commits and short feature branches kept the work easy to review and to undo.",
    ].join("\n"),
    "Coding Details and Code Efficiency": [
      "The queue query was written once as a SQL function in the service layer and reused by the " +
        "patient, doctor and admin routes. This avoided three slightly different versions of the same " +
        "rule.",
      "Indexes were added on the department, status and booking time columns of the token table. With " +
        "about 2,000 test tokens, the queue query ran in a few milliseconds. Inputs are checked on the " +
        "server before any database call, and passwords are hashed before they are saved.",
      "Repeated work was also reduced by sending only the changed token to the screens instead of the " + "full list.",
    ].join("\n"),
    "Testing Approach": [
      "Testing began with small checks on single functions and moved up to the whole system. Each " +
        "level had its own goal. Unit tests checked the rules for ordering and estimating. Integration " +
        "tests checked the API with the database. System tests followed a full patient journey. A beta " +
        "round used real users.",
      "Each level was run after the one before it passed, so a fault was found as early and as cheaply " +
        "as possible. Every test case was written down before it was run, with the expected result, so " +
        "that the outcome could be judged without opinion. Failed cases were fixed and run again, and " +
        "the full list was repeated before the beta round began.",
    ].join("\n"),
    "Unit Testing": [
      "Unit testing checked the smallest parts of the backend on their own. The main targets were the " +
        "token ordering function, the waiting time estimate, the token expiry rule and the input checks.",
      "Each function was given normal, empty and extreme inputs. For example, the ordering function " +
        "was tested with only elderly patients, with an emergency token that arrived last, and with an " +
        "empty queue. Two early failures in the expiry rule were found and fixed.",
      "The tests were written with a simple test runner and were run again after every change to the " + "queue code.",
    ].join("\n"),
    "Integration Testing": [
      "Integration testing checked that the modules work together. The API was called with real " +
        "requests against a test PostgreSQL database, and the results were compared with the expected " +
        "rows.",
      "The main flows were booking a token, calling the next patient and finishing a consultation. " +
        "Each flow also checked that the Socket.IO event reached a connected test client. One failure " +
        "was found, where a skipped token was still counted in the position, and it was corrected.",
      "The test database was reset before each run so that earlier data could not change the results.",
    ].join("\n"),
    "Beta Testing": [
      "A beta round was run with a small group of volunteers. Ten classmates acted as patients, two as " +
        "reception staff, and one as a doctor, and they used the system for a simulated OPD morning.",
      "The group booked tokens on phones and at a tablet kiosk, followed their positions and answered " +
        "a short questionnaire. Most users found the booking easy, and a few asked for a bigger token " +
        "number on the kiosk receipt, which was added after the round.",
      "The questionnaire asked about ease of booking, the clarity of the position and the use of the " +
        "SMS reminder.",
    ].join("\n"),
    "Modifications and Improvements": [
      "Several changes were made after testing and the beta round. The token number on the patient " +
        "card was made larger. The kiosk screen now returns to the start after 30 seconds without a " +
        "touch.",
      "The position count was corrected to ignore skipped tokens. An SMS retry was added so that a " +
        "failed message is sent again once. The estimate now ignores consultations longer than one hour, " +
        "which come from a doctor who forgot to press finish.",
      "Each change was tested again after it was made.",
    ].join("\n"),
    "Test Cases": [
      "Test cases were written for each module before the tests were run. A test case has an id, a " +
        "short description, the expected result, the actual result and a status of pass or fail.",
      "The cases cover booking, ordering, calling, skipping, expiry, SMS sending and reports. The " +
        "tables below list the unit and system test cases with the result of each run.",
      "A failed case was fixed, and the same case was then run again until it passed.",
      "The unit and system cases are shown in the next two tables.",
    ].join("\n"),
    "Results and Discussion": [
      "The tests showed that the main flows of QueueEase work as planned. Most failures came from edge " +
        "cases in the queue, such as a skipped token or a token that expired while a patient was being " +
        "called.",
      "In the beta round, patients needed fewer visits to the reception desk. The estimated waiting " +
        "time stayed within about five minutes of the real wait for most tokens. The estimate was weaker " +
        "in the first hour of the day, when few consultations had finished.",
    ].join("\n"),
    "Test Reports": [
      "The test report summarises the results of every level. Out of 85 test cases, 79 passed on the " +
        "first run and 6 failed. All six failures were fixed and the cases were run again until they " +
        "passed.",
      "The failures were two in unit tests, two in integration tests, one in system tests and one in " +
        "the beta round. The table below shows the totals for each test type.",
      "The failed cases were fixed and tested again, so the final build passed every case in the list.",
    ].join("\n"),
    "User Documentation": [
      "A patient opens the web application, enters a phone number and chooses a department to book a " +
        "token. The token card then shows the number, the position and the estimated wait. At the kiosk, " +
        "the patient taps a department and takes the printed number.",
      "Reception staff log in, open a counter and use the flag buttons for elderly or emergency " +
        "patients. A doctor logs in, selects a counter and presses Call next. The administrator opens " +
        "the report page and chooses a date.",
    ].join("\n"),
    Conclusions: [
      "QueueEase was built and tested as an online token and queue management system for the OPD. It " +
        "met its objectives of online booking, a live position, an estimated wait, SMS reminders and " +
        "daily reports.",
      "The project showed that a small web stack can handle the daily queue of an OPD and that live " +
        "information lowers crowding in the hall. The system is a working base that the hospital can " +
        "extend.",
      "The beta round also gave useful ideas for the next version, which are listed in the " +
        "recommendations of the next section.",
    ].join("\n"),
    "Significance of the System": [
      "QueueEase matters to the three groups who meet in the OPD. Patients wait with less stress " +
        "because they know their position and can leave the hall safely. Staff answer fewer repeated " +
        "questions. Doctors see patients in a steady order.",
      "For the hospital, the daily reports give facts about waiting time and patient load, which can " +
        "guide staff decisions.",
      "The design is also small enough that a student team or a hospital technician can maintain it.",
      "The idea is simple enough to be copied by other hospitals.",
    ].join("\n"),
    Recommendation: [
      "It is recommended that [Hospital name] runs QueueEase in one department first and adds the " +
        "others after a month of use. Staff should receive a short training on the reception and doctor " +
        "screens.",
      "The kiosk should be placed near the entrance with a staff member nearby for the first week. The " +
        "SMS balance should be checked each month so that reminders do not stop.",
      "Finally, a person should be named to manage counters and flags, so that the data stays correct.",
    ].join("\n"),
    "Problem Statement": [
      "Patients in the OPD wait in crowded halls without knowing their position or the waiting time. " +
        "Paper tokens give no live information, patients who step out miss their turn, and urgent cases " +
        "are handled by hand.",
      "A system is needed that issues tokens online, shows the live queue, reminds patients by SMS and " +
        "lets staff handle priority cases.",
      "The hospital needs a low-cost answer that works with the staff and the equipment it already has.",
      "The project therefore asks how a simple web system can make the OPD queue visible and orderly.",
    ].join("\n"),
    Methodology: [
      "The project will follow an iterative approach. The work will be divided into short cycles, and " +
        "each cycle will add one working part, such as booking, the queue or the SMS reminder.",
      "At the end of each cycle, the part will be shown to a supervisor and a few users, and their " +
        "feedback will shape the next cycle. The steps are listed below.",
      "1. Study the OPD process and collect requirements.",
      "2. Design the data model and the screens.",
      "3. Build and test the backend and the frontend module by module.",
      "4. Run a beta round and write the report.",
    ].join("\n"),
    "Requirement Identification": [
      "The requirements will be found by watching the OPD process, by talking to staff and by reading " +
        "the forms the hospital uses today. The needs of patients, reception staff, doctors and the " +
        "administrator will be listed separately.",
      "Each need will then be written as a clear statement and given a priority.",
      "The final list will be checked with the supervisor and with one staff member of the OPD before " +
        "design begins. Any need that is not clear will be asked about again, so that the design does " +
        "not rest on a guess.",
    ].join("\n"),
    "Requirement Collection": [
      "Requirements will be collected through observation, short interviews and a small questionnaire. " +
        "Two mornings at the OPD will be spent noting how patients arrive, how long a consultation takes " +
        "and where questions are asked.",
      "Interviews will be held with a receptionist, a doctor and a few waiting patients. The answers " +
        "will be written down and grouped into functions and qualities.",
      "A summary sheet of all answers will be kept for the design work and for the final report.",
      "Conflicting answers will be settled with the supervisor.",
    ].join("\n"),
    "Feasibility Study": [
      "The feasibility study will check three sides of the project. The technical side asks whether " +
        "the tools and the skills are available. The operational side asks whether staff and patients " +
        "can use the system. The economic side asks whether the cost is small enough for a hospital to " +
        "accept.",
      "The three studies below give a short answer for each side. If any side fails, the plan will be " +
        "changed before building begins. Together they decide whether the project goes ahead as planned.",
    ].join("\n"),
    Technical: [
      "The project is technically possible. React, Node.js, Express, PostgreSQL and Socket.IO are free " +
        "and well documented, and the team already has experience with them.",
      "The SMS gateway offers an API that can be called from Node.js. The kiosk needs only a tablet " +
        "with a browser, so no special hardware will be built.",
      "The system also runs on a low-cost server, so no special equipment is needed on the hospital " + "side.",
      "Any missing skill, such as the use of the SMS gateway, will be learned from its documentation " +
        "during the first weeks.",
    ].join("\n"),
    Operational: [
      "The system fits the way the OPD already works. Patients still take a token and wait for a call, " +
        "but they get more information. Staff need to learn only two screens, and the doctor needs only " +
        "one button.",
      "The kiosk and the web booking give two ways in, so patients without a smartphone are not left " + "out.",
      "A short guide and a one-hour demonstration will be enough to train the reception staff and the " + "doctors.",
      "Patients who prefer to ask at the desk will still be served, since the reception can also issue " + "tokens.",
    ].join("\n"),
    Economic: [
      "The cost of the project is small. The main items are hosting, a domain, SMS credits and one " +
        "tablet for the kiosk, and the total is about NPR 42,000 for the first year.",
      "The hospital saves staff time because the reception answers fewer repeated questions. Since the " +
        "software is built on free tools, there is no licence fee. The project is therefore economically " +
        "feasible.",
      "The cost will be kept low by using free tools and by choosing a small hosting plan.",
    ].join("\n"),
    "High Level Design of System": [
      "At a high level, QueueEase has a React frontend, an Express API, a PostgreSQL database and a " +
        "Socket.IO server. Patients, staff and doctors use the frontend in a browser. The API handles " +
        "requests and the database stores tokens and counters.",
      "Socket.IO pushes queue changes to the screens, and a notification job sends the SMS through the " + "gateway.",
      "A single database keeps all tokens, so the screens always show the same queue.",
      "The same structure works on a phone, a computer and a kiosk tablet, because all of them use the " + "browser.",
    ].join("\n"),
    "Gantt Chart": [
      "The Gantt chart shows the main tasks of the project over fourteen weeks. Study and requirements " +
        "come first, followed by design, development, testing and report writing, with some tasks " +
        "overlapping.",
    ].join("\n"),
    "Expected Outcome": [
      "The project will produce a working web application for the OPD. A patient will be able to book " +
        "a token online or at a kiosk, see the live position and the estimated wait, and receive an SMS " +
        "when the turn is close.",
      "Staff and doctors will be able to run the queue from their own screens, and the administrator " +
        "will be able to read daily reports. The project will also produce a report with the design and " +
        "the test results.",
    ].join("\n"),
    "Scope and Limitation": [
      "The scope of the project covers token booking, the live queue, SMS reminders, counter " +
        "management, a doctor screen and daily reports for one hospital.",
      "The project has some limits. It will not take online payments, store medical records or book " +
        "visits for later days. The waiting time is an estimate and can be wrong when a patient needs a " +
        "long consultation. SMS depends on the gateway and on the mobile network.",
      "The system also depends on the hospital supplying a stable internet connection at the reception " +
        "and the kiosk.",
    ].join("\n"),
    Budget: [
      "The budget covers the items needed to build, host and test the system. It is a student project, " +
        "so most tools will be free. The paid items are hosting, a domain, SMS credits, a kiosk tablet " +
        "with a stand, printing and some travel and internet.",
      "The table below lists each item and its cost in Nepali rupees (NPR). The total will be about " + "NPR 42,000.",
      "A small amount is kept inside each item for price changes.",
      "Prices are estimates from local shops and can change.",
    ].join("\n"),
    Timeline: [
      "The project will be completed in fourteen weeks. The first two weeks will go to the study and " +
        "the requirements. Weeks three and four will go to the design.",
      "Development will take weeks five to ten, with a module finished about every week. Testing will " +
        "run from week nine to twelve. The last two weeks will be used for the beta round, the report " +
        "and the final changes.",
      "A weekly review with the supervisor will keep the work on schedule.",
    ].join("\n"),
    Conclusion: [
      "QueueEase gives the OPD a simple way to issue tokens online, show the live queue and remind " +
        "patients by SMS. Patients wait with more information, staff handle fewer repeated questions and " +
        "doctors see patients in order.",
      "The project uses free tools and a small budget, and it can start with one department. It is a " +
        "practical answer to the crowded waiting hall.",
      "A short pilot in one department will show how well it fits.",
      "QueueEase is therefore a sensible project for a hospital that wants a smaller crowd in its OPD.",
    ].join("\n"),
    "System Analysis and Design": [
      "This chapter analyses the OPD process and then designs QueueEase. The analysis finds the users, " +
        "the requirements and the data. The design turns them into models, an architecture and a " +
        "database.",
      "The chapter first gives the analysis in four parts and then moves to the design in four parts, " +
        "so that every design choice can be traced to a need found in the analysis. It ends with the " +
        "data, process and architecture models that guide the build.",
      "The chapter uses the same names for users, tokens and counters throughout.",
    ].join("\n"),
    "System Analysis": [
      "The system has four kinds of users. A patient books and follows a token. Reception staff run " +
        "counters and priority flags. A doctor calls patients. An administrator reads reports.",
      "The main process is simple. A token is booked, waits in a queue, is called by a doctor and is " +
        "finished. Every step changes the token status and the queue, and each change is pushed to the " +
        "screens that watch it.",
      "The analysis also notes the data that each user creates or reads, which becomes the base of the " +
        "data model.",
    ].join("\n"),
    "Requirement Analysis": [
      "The requirements are grouped into functional and non-functional ones. Functional needs include " +
        "booking, position, SMS, counters, calling and reports. Non-functional needs include speed, " +
        "security and ease of use.",
      "Each requirement was checked against the OPD process to make sure that it is needed, clear and " +
        "testable. The table of priorities shows which ones come first.",
      "Requirements that were unclear were asked about again with a staff member of the OPD.",
      "Requirements that depend on one another, such as the call button and the position count, were " +
        "studied together.",
    ].join("\n"),
    "Feasibility Analysis": [
      "QueueEase is feasible on three sides. Technically, the tools are free and known to the team. " +
        "Operationally, it keeps the familiar idea of a token and adds only two simple staff screens. " +
        "Economically, the first-year cost is about NPR 42,000.",
      "The main risk is the SMS gateway, which depends on the mobile network. The system keeps working " +
        "without it, because the live position stays visible on the screen.",
      "The study therefore finds that the project can go ahead with the planned tools and budget.",
    ].join("\n"),
    "Data Modelling": [
      "The data model uses PostgreSQL tables for users, patients, departments, counters, tokens, " +
        "consultations and SMS logs. The ER diagram below shows the entities and their links.",
    ].join("\n"),
    "Process Modelling": [
      "The process model describes how data moves through the system. A patient request creates a " +
        "token, the queue module orders it, and the doctor action ends it. The data flow diagrams (DFD) " +
        "below show the levels.",
    ].join("\n"),
    "Architectural Design": [
      "QueueEase uses a three-tier structure. The React frontend is the presentation tier, the Express " +
        "API is the logic tier and PostgreSQL is the data tier. Socket.IO runs beside the API for live " +
        "updates. The figure below shows the structure.",
    ].join("\n"),
    "Database Schema Design": [
      "The schema defines each table with its columns, keys and links. The tokens table holds the " +
        "patient, department, counter, priority flag, status and times. The figure below shows the " +
        "tables and the keys between them.",
    ].join("\n"),
    "Physical DFD": [
      "The physical DFD shows the real parts that carry the data: the browser, the kiosk, the API " +
        "server, the database and the SMS gateway. Arrows show which part sends a token request, an " +
        "event or a message to which.",
    ].join("\n"),
    Implementation: [
      "QueueEase was implemented in four steps: the database and authentication, the token and queue " +
        "logic, the live updates and the SMS job, and finally the React screens.",
      "Each step was built in a feature branch and merged after its tests passed. The sections below " +
        "list the tools and describe each module.",
      "The final system was then tested with a set of 2,000 sample tokens to check its speed.",
      "Environment settings such as database and gateway keys were kept in a separate file outside the " + "code.",
    ].join("\n"),
    "Tools Used": [
      "The tools used in the project are listed below.",
      "- React for the patient, kiosk, reception, doctor and admin screens.",
      "- Node.js with Express for the REST API.",
      "- PostgreSQL for the data, with SQL queries written in the service layer.",
      "- Socket.IO for live queue updates.",
      "- An SMS gateway, [SMS gateway name], for reminders.",
      "- Git for version control and a code editor for writing the code.",
      "All of the tools are free to use, which keeps the cost of the project low.",
    ].join("\n"),
    "Implementation Details of Modules": [
      "The system is made of six modules. The authentication module registers users and signs a JSON " +
        "Web Token (JWT) for each login. The token module books, expires and cancels tokens.",
      "The queue module orders the waiting tokens and gives the position. The counter module opens and " +
        "closes counters. The notification module sends SMS reminders, and the report module counts " +
        "tokens and averages waiting time by day. Each module has its own routes and services.",
      "The modules share one database connection and one error handler, so that a failure is reported " +
        "in the same form everywhere.",
    ].join("\n"),
    Testing: [
      "Testing was done in four parts: unit tests for single functions, integration tests for the API " +
        "with the database, system tests for full journeys and a beta round with users.",
      "The test cases for unit testing and system testing are listed in the tables of this chapter, " +
        "and the totals appear in the test summary.",
      "The results of each level were written in a table, and every failed case was fixed and run " + "again.",
      "Together the levels cover single functions, linked modules, whole journeys and real users.",
    ].join("\n"),
    "Test Cases for Unit Testing": [
      "The unit test cases cover the token ordering, the waiting time estimate, the expiry rule and " +
        "the input checks. Each case lists the input and the expected result.",
      "All unit cases passed after the fixes made to the expiry rule.",
      "A case with a failed result was fixed in the code and then run again until it passed. The table " +
        "below shows a part of the unit cases, with the id, the description and the result of each. " +
        "Inputs were chosen to cover normal use, empty data and extreme values.",
    ].join("\n"),
    "Test Cases for System Testing": [
      "The system test cases follow whole journeys of each user. A patient books a token and receives " +
        "an SMS. Staff open a counter and flag a patient. A doctor calls, skips and finishes a " +
        "consultation. The administrator opens a daily report.",
      "Every case lists the steps, the expected result and the actual result.",
      "Both a passed and a failed case are shown in the table below, so that the reader can see how a " +
        "fault was recorded.",
      "Each case was run on a phone and on the kiosk tablet.",
    ].join("\n"),
    "Conclusion and Future Recommendations": [
      "QueueEase was built as planned and met the objectives of online booking, a live queue, SMS " +
        "reminders and daily reports. The tests and the beta round showed that the main flows work.",
      "The system can be extended with more departments, a mobile application and better estimates, " +
        "which are described in the recommendations.",
      "The recommendations come from problems that the team met and from comments given by the beta " +
        "users. The first step would be to run the system in one department of the hospital and to watch " +
        "how the staff use it.",
    ].join("\n"),
    "Lesson Learnt / Outcome": [
      "The project taught the team that the hardest part of a queue is not the list itself but the " +
        "edge cases, such as a patient who does not come or a doctor who forgets to finish.",
      "The team also learned to write small tests early, to keep a rule in one place, and to ask real " +
        "users soon. Working with Socket.IO and an SMS gateway gave practice with live and external " +
        "services.",
      "The main outcome is a working system that the hospital can try in one department.",
    ].join("\n"),
    "Future Recommendations": [
      "QueueEase can be improved in several ways.",
      "- Add a mobile application with push notifications in place of SMS.",
      "- Support more departments and a separate queue for each doctor.",
      "- Improve the waiting time estimate with the time of day and the kind of visit.",
      "- Let patients book a token for a later day.",
      "- Add reports for staff planning, such as the busiest hour of each department.",
      "These changes can be made one at a time, without a rewrite of the core.",
    ].join("\n"),
    "Source Code": [
      "The source code is organised in two folders, one for the Express backend and one for the React " +
        "frontend. Selected parts, such as the queue ordering function, are shown below.",
    ].join("\n"),
    Schedule: [
      "The work will be scheduled across fourteen weeks. Study and requirements will take weeks one " +
        "and two, design weeks three and four, development weeks five to ten, testing weeks nine to " +
        "twelve, and the beta round and report weeks thirteen and fourteen.",
      "Each task will have a clear result, and the supervisor will check progress every week.",
      "Any delay in one task will be recovered by using the buffer in the final weeks.",
      "The schedule is shown in the Gantt chart.",
    ].join("\n"),
    "Development Methodology": [
      "An iterative development method will be used. The system will be built in small cycles of about " +
        "one week, and each cycle will add a working part that can be tested.",
      "This method suits the project because the requirements may change after a staff member sees an " +
        "early version. A change then costs a few days and not a whole phase.",
      "Version control with short feature branches will allow each cycle to be reviewed and merged on " + "its own.",
      "Each cycle will end with a short demonstration to the supervisor.",
    ].join("\n"),
    Analysis: [
      "The analysis of the OPD process shows three weak points: the token gives no information, a " +
        "patient who steps out misses the turn, and urgent cases are moved by hand. QueueEase answers " +
        "each of them.",
      "The live position removes the need to stay near the door. The SMS brings the patient back in " +
        "time. A priority flag puts elderly and emergency patients ahead in the queue without a manual " +
        "change.",
      "The analysis also shows that three of the four user groups need only one or two screens, which " +
        "keeps the interface simple.",
    ].join("\n"),
    "Algorithm Details": [
      "Two rules drive the queue. The first orders the tokens. The second estimates the waiting time " +
        "of each token.",
      "1. Collect the waiting tokens of a department.",
      "2. Place emergency tokens first, then elderly tokens, then the others.",
      "3. Inside each group, order the tokens by booking time, so the earliest comes first.",
      "4. For each counter, take the last five finished consultations and find their average length.",
      "5. Estimate the wait of a token as its position multiplied by the average, divided by the " +
        "number of open counters.",
      "6. Recalculate after every call, skip or finish, and push the new values to the screens.",
    ].join("\n"),
    "Result Analysis": [
      "The results were studied by comparing the estimated wait with the real wait of 120 test tokens. " +
        "About 80 percent of the estimates were within five minutes of the real wait.",
      "The estimate was weaker in the first hour, when few consultations had finished, and when a " +
        "doctor took a long break. In the beta round, patients needed fewer visits to the reception, and " +
        "the SMS arrived before the turn in almost every case.",
      "These results suggest that the moving average is good enough for an OPD, though a model that " +
        "knows the kind of visit could do better.",
    ].join("\n"),
  } as Record<string, string>,
  /** A chapter's short lead-in (one or two sentences), by its exact title. */
  leads: {
    Requirements: "This section lists what QueueEase must do and the qualities it must have.",
    Introduction: "This chapter introduces the OPD queue problem and the idea behind QueueEase.",
    "Purpose, Scope and Applicability":
      "This section states why QueueEase exists, how far it goes and where it applies.",
    "Requirements and Analysis": "This chapter studies the problem and the needs of patients, staff and doctors.",
    Design: "This chapter explains how QueueEase is structured, from data to screens.",
    "Implementation and Testing": "This chapter describes how QueueEase was built and how it was tested.",
    "Testing Approach": "This section describes the kinds of tests that were run and why.",
    "Results and Discussion": "This chapter reports what the tests and the beta round showed.",
    Conclusions: "This chapter closes the report with what was achieved and what is left.",
    Conclusion: "This chapter summarises the project and what it offers the OPD.",
    Methodology: "This section describes how the project will be carried out, step by step.",
    "Requirement Identification": "This section describes how the needs of the OPD will be found and listed.",
    "Feasibility Study": "This section checks whether QueueEase can be built and used with the resources at hand.",
    "Background Study and Literature Review":
      "This chapter looks at how queues are handled today and what earlier work offers.",
    "System Analysis and Design": "This chapter analyses the needs and then designs QueueEase to meet them.",
    "System Analysis": "This section studies the processes and the data that QueueEase works with.",
    "Feasibility Analysis":
      "This section checks whether QueueEase is possible in technical, operational and economic terms.",
    "System Design": "This section shows how QueueEase is structured and how its data is kept.",
    Implementation: "This chapter explains the tools and the way each module of QueueEase was built.",
    Testing: "This chapter explains how QueueEase was tested at each level.",
    "Conclusion and Future Recommendations": "This chapter sums up the work and suggests what can be added next.",
  } as Record<string, string>,
  /** Each table's rows under its header (the header itself not included), by its exact caption. */
  tables: {
    "Requirement Prioritization": [
      ["High", "Book a token online or at a kiosk", "Functional", "Planned"],
      ["High", "Show live position and estimated wait", "Functional", "Planned"],
      ["High", "Doctor calls the next patient", "Functional", "Planned"],
      ["Medium", "Send an SMS when the turn is close", "Functional", "Planned"],
      ["Medium", "Priority for elderly and emergency patients", "Functional", "Planned"],
      ["Low", "Daily reports for the administrator", "Functional", "Planned"],
      ["Medium", "Queue screen updates within two seconds", "Non-functional", "Planned"],
    ],
    "Estimated Budget": [
      ["Hosting and domain", "Server and domain name for one year", "9,000"],
      ["Kiosk tablet", "Touch tablet with a browser for the kiosk", "18,000"],
      ["Kiosk stand", "Wall or floor stand for the tablet", "2,500"],
      ["SMS credits", "Reminder messages for testing and the beta round", "5,000"],
      ["Internet and travel", "Data packs and visits to the hospital", "4,000"],
      ["Printing and binding", "Report copies and user guide", "3,500"],
      ["Total", "", "42,000"],
    ],
    "Estimated Cost": [
      ["Hosting and domain", "Server and domain name for one year", "9,000"],
      ["Kiosk tablet", "Touch tablet with a browser for the kiosk", "18,000"],
      ["SMS credits", "Reminder messages for testing and the beta round", "5,000"],
      ["Internet and travel", "Data packs and visits to the hospital", "4,000"],
      ["Printing and binding", "Report copies and user guide", "3,500"],
      ["Total", "", "39,500"],
    ],
    "Comparison of Similar Systems": [
      ["Online token booking", "No", "Yes", "Yes"],
      ["Handles walk-in patients", "Yes", "Partly", "Yes"],
      ["Live queue position", "No", "No", "Yes"],
      ["Waiting time estimate", "No", "Partly", "Yes"],
      ["SMS reminder", "No", "Yes", "Yes"],
      ["Priority for urgent cases", "Partly", "No", "Yes"],
    ],
    "Test Cases": [
      [
        "TC-01",
        "Book a token with a valid phone number",
        "Token is created with the next number",
        "Token created with the next number",
        "Pass",
      ],
      [
        "TC-02",
        "Book a second token in the same department",
        "System refuses a duplicate active token",
        "Duplicate refused with a message",
        "Pass",
      ],
      [
        "TC-03",
        "Order tokens with one emergency token",
        "Emergency token is placed first",
        "Emergency token placed first",
        "Pass",
      ],
      [
        "TC-04",
        "Token not used 15 minutes after its slot",
        "Token status changes to expired",
        "Token status changed to expired",
        "Pass",
      ],
      [
        "TC-05",
        "Skipped token and queue position",
        "Position ignores the skipped token",
        "Skipped token was still counted",
        "Fail",
      ],
      [
        "TC-06",
        "Estimate with an empty history",
        "Default estimate of 8 minutes is used",
        "Default estimate of 8 minutes used",
        "Pass",
      ],
    ],
    "Test Summary Report": [
      ["Unit testing", "38", "36", "2"],
      ["Integration testing", "20", "18", "2"],
      ["System testing", "15", "14", "1"],
      ["Beta testing", "12", "11", "1"],
      ["Total", "85", "79", "6"],
    ],
    "System Test Cases": [
      [
        "ST-01",
        "Patient books a token and views the card",
        "Card shows number, position and wait",
        "Card showed number, position and wait",
        "Pass",
      ],
      [
        "ST-02",
        "Kiosk user books a walk-in token",
        "Printed number is shown on the screen",
        "Number shown on the screen",
        "Pass",
      ],
      [
        "ST-03",
        "Three patients ahead of a token",
        "SMS is sent to the patient",
        "SMS received in under a minute",
        "Pass",
      ],
      [
        "ST-04",
        "Staff opens a second counter",
        "Waiting times of all tokens drop",
        "Waiting times dropped after the change",
        "Pass",
      ],
      [
        "ST-05",
        "Doctor presses Call next",
        "Next token is shown on all screens within 2 seconds",
        "Screens updated in about 1 second",
        "Pass",
      ],
      [
        "ST-06",
        "Administrator opens the report of a day",
        "Totals match the token records",
        "One total was off by one skipped token",
        "Fail",
      ],
    ],
  } as Record<string, string[][]>,
  /** Each diagram's lines, in the format the prompt asks for (agent-diagrams.ts). */
  diagrams: {
    entityRelationship: [
      "Entity: Patient (patient_id PK, name, phone, age)",
      "Entity: Token (token_id PK, token_number, status, issued_at)",
      "Entity: Department (department_id PK, name, room)",
      "Entity: Doctor (doctor_id PK, name, specialization)",
      "Entity: Counter (counter_id PK, counter_number, is_open)",
      "Relationship: Patient 1-N Token (books)",
      "Relationship: Department 1-N Doctor (has)",
      "Relationship: Doctor 1-1 Counter (works at)",
      "Relationship: Counter 1-N Token (serves)",
    ].join("\n"),
    dataFlow: [
      "Process: QueueEase",
      "Entity: Patient",
      "Entity: Receptionist",
      "Entity: Doctor",
      "Entity: Administrator",
      "Entity: SMS Gateway",
      "Flow: Patient > System: Token request",
      "Flow: System > Patient: Token number",
      "Flow: System > Patient: Live position",
      "Flow: Receptionist > System: Walk-in token",
      "Flow: System > Receptionist: Queue list",
      "Flow: Doctor > System: Call next",
      "Flow: System > Doctor: Next patient",
      "Flow: Administrator > System: Department details",
      "Flow: System > Administrator: Daily reports",
      "Flow: System > SMS Gateway: Turn alert",
      "Flow: SMS Gateway > System: Delivery status",
    ].join("\n"),
    class: [
      "Class: Patient | patientId: int, name: String, phone: String | bookToken(), cancelToken()",
      "Class: Token | tokenId: int, tokenNumber: int, status: String | issue(), markServed()",
      "Class: Counter | counterId: int, isOpen: boolean | callNext(): Token, estimateWait(): int",
      "Class: Department | departmentId: int, name: String | openCounter()",
      "Class: Staff | staffId: int, name: String | logIn(), logOut()",
      "Class: Doctor | specialization: String | callNextPatient()",
      "Association: Patient 1 -- * Token (books)",
      "Association: Counter 1 -- * Token (serves)",
      "Association: Department 1 -- * Counter (has)",
      "Association: Doctor 1 -- 1 Counter (works at)",
      "Inheritance: Doctor > Staff",
    ].join("\n"),
    useCase: [
      "Actor: Patient",
      "Actor: Receptionist",
      "Actor: Doctor",
      "Actor: Administrator",
      "Use case: Book a token (Patient)",
      "Use case: View live position (Patient)",
      "Use case: Cancel a token (Patient)",
      "Use case: Get an SMS alert",
      "Use case: Issue a walk-in token (Receptionist)",
      "Use case: Open or close a counter (Receptionist)",
      "Use case: Call the next patient (Doctor)",
      "Use case: View daily reports (Administrator)",
      "Use case: Manage departments (Administrator)",
      "Use case: Log in (Patient, Receptionist, Doctor, Administrator)",
      "Include: Book a token > Log in",
      "Extend: Get an SMS alert > Book a token",
    ].join("\n"),
  } satisfies Record<AgentDiagramKind, string>,
};
