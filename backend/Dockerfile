FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Start the server using tsx (we'll ensure "start" script exists in package.json)
EXPOSE 3001

CMD ["npm", "start"]
