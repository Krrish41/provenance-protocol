/** Loads a picture so that the graphics processor may use it. */
export const loadPicture = (url) => new Promise((resolve, reject) => {
  const picture = new Image();
  picture.crossOrigin = 'anonymous'; // without this, a picture from another address cannot be used
  picture.onload = () => resolve(picture);
  picture.onerror = reject;
  picture.src = url;
});
