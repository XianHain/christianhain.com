---
layout: layouts/homepage/homepage.liquid
pageName: homepage
menuTypes: ["navigation"]
permalink: "{%- if pagination.pageNumber == 0 -%}/index.html{%- else -%}/.delete/homepages/{{- pagination.pageNumber -}}/{%- endif -%}"
headTitle: "It's me! Christian"
headDescription: "I'm an Internet power-user, creator, and Certified Scrum Developer® engineer. Specializing in browser-based experiences, my goal is to share what I know."
footerTypes: ["acsd", "webby", "social-proof"]
eleventyExcludeFromCollections: true

lastmod: 2026-11-18T10:11:29Z

canonical: "https://www.christianhain.com"
pagination:
  data: collections.blog
  size: 1
---
