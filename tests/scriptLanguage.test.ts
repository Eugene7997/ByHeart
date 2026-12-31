import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createScript } from "../src/electron/scripts/ingestion/scriptBuilder";

function createScriptFromText(rawText: string) {
  return createScript({ title: "Test script", format: "txt", rawText });
}

function readSpeech(fileName: string) {
  return readFile(path.join(import.meta.dirname, "speeches", fileName), "utf8");
}

describe("Real speeches with mixed languages", () => {
  it.each([
    { speech: "Kennedy in Berlin", fileName: "kennedy-berlin.txt" },
    { speech: "Reagan in Berlin", fileName: "reagan-berlin.txt" },
    { speech: "Obama in Havana", fileName: "obama-havana.txt" },
    { speech: "Obama in Jakarta", fileName: "obama-jakarta.txt" },
    { speech: "Obama in Rio", fileName: "obama-rio.txt" },
  ])("accepts $speech, mostly English", async ({ fileName }) => {
    const text = await readSpeech(fileName);

    expect(() => createScriptFromText(text)).not.toThrow();
  });

  it("rejects Kaine in the Senate, mostly Spanish with an English opening", async () => {
    const text = await readSpeech("kaine-senate-spanish.txt");

    expect(() => createScriptFromText(text)).toThrow(
      expect.objectContaining({ code: "NOT_ENGLISH" }),
    );
  });
});

describe("Scripts that open in another language", () => {
  const french =
    "Bonjour à tous. Aujourd'hui je voudrais vous parler de notre produit.";
  const english =
    "Good morning everyone. Today I want to talk about our new product.";

  it("accepts a mostly English script that opens in French", () => {
    const longFrenchOpening = `${french} `.repeat(20);
    const longerEnglishBody = `${english} `.repeat(60);
    const text = `${longFrenchOpening}\n\n${longerEnglishBody}`;

    expect(() => createScriptFromText(text)).not.toThrow();
  });

  it("rejects a mostly French script that opens in English", () => {
    const longEnglishOpening = `${english} `.repeat(20);
    const longerFrenchBody = `${french} `.repeat(60);
    const text = `${longEnglishOpening}${longerFrenchBody}`;

    expect(() => createScriptFromText(text)).toThrow(
      expect.objectContaining({ code: "NOT_ENGLISH" }),
    );
  });
});

describe("English scripts", () => {
  it.each([
    {
      kind: "standup notes",
      text: "Yesterday: fixed login bug, PR up.\nToday: pair w/ Anil on OAuth.\nBlockers: none.",
    },
    {
      kind: "a tech demo full of product names",
      text: "kubectl apply, then helm upgrade. Grafana, Prometheus, Loki. Redis cache, Kafka topics, gRPC gateway.",
    },
    {
      kind: "a wedding toast",
      text: "Hi everyone, I'm Tom, the best man. I've known Sofia and Matteo since uni. Raise your glasses. Salute!",
    },
    {
      kind: "a list of names from many countries",
      text: "Thank you to Nguyen Thi Minh, Bjorn Andersson, Giulia Rossi, Jose Hernandez and Wojciech Kowalski.",
    },
    {
      kind: "a French menu",
      text: "Tonight: boeuf bourguignon, coq au vin, ratatouille, tarte tatin and creme brulee. Enjoy your meal.",
    },
    {
      kind: "Singlish",
      text: "Eh hello everyone, today I talk about the makan place near my house. The uncle damn steady lah, confirm shiok one.",
    },
    {
      kind: "Nigerian Pidgin",
      text: "How una dey? Today I wan talk about how we take build this business from nothing.",
    },
    {
      kind: "a Scots poem",
      text: "Wee, sleekit, cowrin, tim'rous beastie, O, what a panic's in thy breastie!",
    },
    {
      kind: "Latin sayings",
      text: "Ladies and gentlemen, remember these words: veni, vidi, vici. Carpe diem. Per aspera ad astra.",
    },
    {
      kind: "a Spanish lesson",
      text: "Welcome to Spanish class. Repeat after me.\n\nBuenos días. ¿Cómo estás?\n\nMe llamo Ana. Mucho gusto.\n\nVery good. Now with a partner.",
    },
    {
      kind: "a few foreign words, like café",
      text: "We met at a café in Paris and ordered a crème brûlée and a croissant.",
    },
  ])("accepts $kind", ({ text }) => {
    expect(() => createScriptFromText(text)).not.toThrow();
  });

  it.fails.each([
    {
      kind: "a slide outline",
      text: "Agenda\n\nQ3 revenue\n\nKey wins\n\nRoadmap\n\nRisks\n\nQ&A",
    },
    {
      kind: "a long Spanish quote",
      text: "My grandmother always said: la vida es un sueño, y los sueños, sueños son. I never forgot it.",
    },
    {
      kind: "half English, half French",
      text: "Good evening and welcome.\n\nBonsoir et bienvenue à tous.\n\nTonight we celebrate our team.\n\nCe soir, nous célébrons notre équipe.",
    },
  ])("accepts $kind", ({ text }) => {
    expect(() => createScriptFromText(text)).not.toThrow();
  });
});

describe("Scripts in other languages", () => {
  it.each([
    {
      kind: "French",
      text: "Bonjour, je m'appelle Claire et je suis ravie de vous présenter les résultats du trimestre. Nous avons gagné douze nouveaux clients.",
    },
    {
      kind: "French with English business words",
      text: "Bonjour à tous. Le meeting de ce matin porte sur le marketing, le cloud et notre nouveau business model.",
    },
    {
      kind: "Spanish",
      text: "Hola a todos, soy Marta. Hoy les voy a contar cómo empezamos esta empresa en un garaje.",
    },
    {
      kind: "German",
      text: "Liebe Gäste, wir freuen uns sehr, dass ihr heute mit uns feiert. Danke, dass ihr alle gekommen seid.",
    },
    {
      kind: "German with English business words",
      text: "Guten Morgen. Unser Team hat das Feature im letzten Sprint released. Das Feedback der User ist super.",
    },
    {
      kind: "Dutch",
      text: "Goedemiddag allemaal. Ik ga jullie vandaag iets vertellen over ons nieuwe project.",
    },
    {
      kind: "Swedish",
      text: "God morgon allihop. Idag ska jag berätta om vårt nya projekt.",
    },
    {
      kind: "Danish",
      text: "Godmorgen alle sammen. I dag vil jeg fortælle om vores nye projekt.",
    },
    {
      kind: "Italian",
      text: "Buonasera a tutti. Stasera vorrei ringraziare le persone che hanno reso possibile questo progetto.",
    },
    {
      kind: "Portuguese",
      text: "Boa noite a todos. Hoje eu quero agradecer às pessoas que tornaram este projeto possível.",
    },
    {
      kind: "Polish",
      text: "Dzień dobry wszystkim. Dzisiaj chciałbym opowiedzieć o naszym nowym projekcie.",
    },
    {
      kind: "Turkish",
      text: "Herkese günaydın. Bugün size yeni projemizden bahsetmek istiyorum.",
    },
    {
      kind: "Vietnamese",
      text: "Chào mọi người. Hôm nay tôi muốn nói về dự án mới của chúng tôi.",
    },
    {
      kind: "Malay",
      text: "Selamat pagi semua. Hari ini saya ingin berkongsi tentang projek baru kami.",
    },
    {
      kind: "Chinese",
      text: "大家早上好。今天我想谈谈我们的产品。",
    },
    {
      kind: "Japanese",
      text: "皆さん、おはようございます。今日は新しいプロジェクトについてお話しします。",
    },
    {
      kind: "Korean",
      text: "여러분 안녕하세요. 오늘은 새로운 프로젝트에 대해 말씀드리겠습니다.",
    },
    {
      kind: "Arabic",
      text: "صباح الخير جميعا. اليوم أود أن أتحدث عن مشروعنا الجديد.",
    },
  ])("rejects $kind", ({ text }) => {
    expect(() => createScriptFromText(text)).toThrow(
      expect.objectContaining({ code: "NOT_ENGLISH" }),
    );
  });

  it.fails.each([
    {
      kind: "Swahili",
      text: "Habari za asubuhi. Leo ningependa kuzungumza kuhusu mradi wetu mpya.",
    },
    {
      kind: "Hindi",
      text: "सभी को नमस्कार। आज मैं हमारी नई परियोजना के बारे में बात करना चाहता हूँ।",
    },
    {
      kind: "Chinese in English letters",
      text: "Dajia hao, wo jiao Li Wei. Jintian wo xiang jieshao women de xin chanpin.",
    },
    {
      kind: "Hindi in English letters",
      text: "Namaste doston, aaj main aapko hamare naye product ke baare mein bataunga.",
    },
  ])("rejects $kind", ({ text }) => {
    expect(() => createScriptFromText(text)).toThrow(
      expect.objectContaining({ code: "NOT_ENGLISH" }),
    );
  });
});
