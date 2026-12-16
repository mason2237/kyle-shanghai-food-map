function utensils(context, x, y) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = "white";
  context.lineWidth = 1.95;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(1, 2);
  context.lineTo(1, 6.6);
  context.quadraticCurveTo(1, 9, 4.5, 9);
  context.quadraticCurveTo(8, 9, 8, 6.6);
  context.lineTo(8, 2);
  context.moveTo(4.5, 2);
  context.lineTo(4.5, 15);
  context.moveTo(17, 5.5);
  context.ellipse(13.7, 5.5, 3.3, 4, 0, 0, Math.PI * 2);
  context.moveTo(13.7, 9.5);
  context.lineTo(13.7, 15);
  context.stroke();
  context.restore();
}

function sprite(width, height, draw) {
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  draw(context);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function restaurantPin(color, approximate = false) {
  return sprite(38, 44, (context) => {
    context.beginPath();
    context.moveTo(19, 42);
    context.bezierCurveTo(14, 36, 2.5, 27, 2.5, 19);
    context.bezierCurveTo(2.5, 9.5, 9.5, 2.5, 19, 2.5);
    context.bezierCurveTo(28.5, 2.5, 35.5, 9.5, 35.5, 19);
    context.bezierCurveTo(35.5, 27, 24, 36, 19, 42);
    context.closePath();
    context.fillStyle = color;
    context.save();
    context.shadowColor = "#57241670";
    context.shadowBlur = 5;
    context.shadowOffsetY = 2;
    context.fill();
    context.restore();
    context.lineJoin = "round";
    context.lineWidth = 2.5;
    context.strokeStyle = "#fff";
    context.stroke();
    if (approximate) {
      context.strokeStyle = "#ffe3cf";
      context.lineWidth = 1.5;
      context.setLineDash([3, 2]);
      context.beginPath();
      context.arc(19, 18.5, 13, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    utensils(context, 10.5, 10.5);
  });
}

export function installMarkerImages(map) {
  map.addImage("restaurant-pin", restaurantPin("#e44425"), { pixelRatio: 2 });
  map.addImage("restaurant-approximate-pin", restaurantPin("#e44425", true), { pixelRatio: 2 });
  map.addImage("restaurant-closed-pin", restaurantPin("#586965"), { pixelRatio: 2 });
  map.addImage("restaurant-cutlery", sprite(20, 19, (context) => utensils(context, 1, 1)), { pixelRatio: 2 });
}
