export function helloCommand(options){
  const greeting = options.name ? `Hello, ${options.name}!` : 'Hello!';
  console.log(greeting);
}
